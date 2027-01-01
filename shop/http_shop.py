"""HTTP adapter with the same surface the graph uses against mock Shop.

Default remains the in-memory Shop. Point the graph at the real API by constructing
HttpShop(base_url=..., customer_id=..., reference_date=...) or create_shop(...).
"""

from __future__ import annotations

from contextlib import contextmanager
import copy
from datetime import datetime, timezone
import json
import os
import time
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from .tools import (
    ACTION_LABELS,
    IRREVERSIBLE,
    NODE_POLICY_IDS,
    SCOPES,
    Shop,
    fail,
    ok,
)


TOOL_ROUTES = {
    "search_products": ("GET", "/products", "query"),
    "get_product": ("GET", "/products/{product_id}", None),
    "check_stock": ("GET", "/products/{product_id}/stock", "query"),
    "get_reviews": ("GET", "/products/{product_id}/reviews", None),
    "list_orders": ("GET", "/orders", None),
    "get_order": ("GET", "/orders/{order_id}", None),
    "track_shipment": ("GET", "/orders/{order_id}/shipment", None),
    "check_cancel_items": ("POST", "/orders/{order_id}/cancel-items/preview", "json"),
    "change_shipping_address": ("PATCH", "/orders/{order_id}/address", "json"),
    "cancel_order": ("POST", "/orders/{order_id}/cancel", "json"),
    "cancel_items": ("POST", "/orders/{order_id}/cancel-items", "json"),
    "check_refund_eligibility": ("GET", "/orders/{order_id}/return-eligibility", "query"),
    "request_refund": ("POST", "/orders/{order_id}/returns", "json"),
    "request_exchange": ("POST", "/orders/{order_id}/exchanges", "json"),
    "schedule_return_pickup": ("POST", "/orders/{order_id}/pickup", "json"),
    "get_payment": ("GET", "/orders/{order_id}/payment", None),
    "get_refund_status": ("GET", "/orders/{order_id}/refund", None),
    "issue_receipt": ("POST", "/orders/{order_id}/receipt", "json"),
    "list_payment_methods": ("GET", "/payment-methods", None),
    "search_faq": ("GET", "/faq", "query"),
    "get_policy": ("GET", "/policies/{policy_id}", None),
    "escalate_to_human": ("POST", "/tickets", "json"),
}


class HttpShop:
    """Thin HTTP client mirroring Shop.invoke / confirmation_card / policy_context / order_summary / trace."""

    def __init__(self, base_url, customer_id, reference_date=None, emit=None, timeout=30):
        self.base_url = base_url.rstrip("/")
        self.customer_id = customer_id
        self.reference_date = reference_date or os.environ.get("REFERENCE_DATE") or "2026-10-22"
        self.emit = emit
        self.timeout = timeout
        self.trace = []
        self.db = {}  # graph/grader may peek; HTTP adapter keeps no local DB
        self.initial = {}

    def record_call(self, record):
        record.setdefault("started", datetime.now(timezone.utc).isoformat())
        record.setdefault("finished", datetime.now(timezone.utc).isoformat())
        self.trace.append(record)
        if self.emit:
            self.emit("tool", **record)

    @contextmanager
    def defer_call_events(self):
        emit, offset = self.emit, len(self.trace)
        self.emit = None
        try:
            yield
        finally:
            self.emit = emit
            if emit:
                for record in self.trace[offset:]:
                    emit("tool", **record)

    def _headers(self, idempotency_key=None):
        headers = {
            "Accept": "application/json",
            "Content-Type": "application/json",
            "X-Customer-Id": self.customer_id,
            "X-Reference-Date": self.reference_date,
        }
        if idempotency_key:
            headers["Idempotency-Key"] = str(idempotency_key)
        return headers

    def _request(self, method, path, query=None, body=None, idempotency_key=None):
        url = self.base_url + path
        if query:
            url += "?" + urlencode({key: value for key, value in query.items() if value is not None}, doseq=True)
        data = None if body is None else json.dumps(body, ensure_ascii=False).encode("utf-8")
        request = Request(url, data=data, headers=self._headers(idempotency_key), method=method)
        try:
            with urlopen(request, timeout=self.timeout) as response:
                raw = response.read().decode("utf-8")
                return json.loads(raw) if raw else {}
        except HTTPError as error:
            raw = error.read().decode("utf-8")
            try:
                return json.loads(raw)
            except json.JSONDecodeError:
                return fail("INTERNAL_ERROR", f"HTTPError: {error.code} {raw}")
        except URLError as error:
            return fail("INTERNAL_ERROR", f"URLError: {error.reason}")

    def _call_api(self, name, arguments, tool_call_id=None):
        if name not in TOOL_ROUTES:
            return fail("UNKNOWN_TOOL", "Unknown domain tool: " + name)
        method, template, mode = TOOL_ROUTES[name]
        path = template.format(**{key: arguments[key] for key in arguments if "{" + key + "}" in template})
        payload = {key: value for key, value in arguments.items() if "{" + key + "}" not in template}
        idem = tool_call_id if name in IRREVERSIBLE else None
        if mode == "query":
            # item_ids may be list; keep as repeated or comma — server accepts both styles
            query = {}
            for key, value in payload.items():
                query[key] = value
            return self._request(method, path, query=query, idempotency_key=idem)
        if mode == "json":
            return self._request(method, path, body=payload or {}, idempotency_key=idem)
        return self._request(method, path, idempotency_key=idem)

    def invoke(self, name, arguments, turn, tool_call_id=None):
        start = time.perf_counter()
        record = {
            "kind": "tool",
            "turn": turn,
            "name": name,
            "arguments": copy.deepcopy(arguments),
            "irreversible": name in IRREVERSIBLE,
            "started": datetime.now(timezone.utc).isoformat(),
        }
        known = {tool for tools in SCOPES.values() for tool in tools}
        if name not in known:
            output = fail("UNKNOWN_TOOL", "Unknown domain tool: " + name)
        else:
            try:
                output = self._call_api(name, arguments, tool_call_id=tool_call_id)
            except TypeError as error:
                output = fail("INVALID_ARGUMENT", f"{type(error).__name__}: {error}")
            except Exception as error:
                output = fail("INTERNAL_ERROR", f"{type(error).__name__}: {error}")
        record.update(output=copy.deepcopy(output), changes={})
        record["finished"] = datetime.now(timezone.utc).isoformat()
        record["total_ms"] = (time.perf_counter() - start) * 1000
        self.record_call(record)
        return output

    def confirmation_card(self, action, arguments):
        result = self._request("POST", "/actions/preview", body={"action": action, "arguments": arguments})
        if isinstance(result, dict) and result.get("ok") and "confirmation_card" in result:
            return result["confirmation_card"]
        lines = ["[처리 내용 확인]", "행동: " + ACTION_LABELS.get(action, action), "주문번호: " + str(arguments.get("order_id", ""))]
        if isinstance(result, dict) and result.get("message"):
            lines.append("확인 결과: " + result["message"])
        return "\n".join(lines)

    def policy_context(self, node):
        result = self._request("GET", f"/policy-context/{node}")
        if isinstance(result, dict):
            return result
        return {policy_id: "" for policy_id in NODE_POLICY_IDS.get(node, ())}

    def order_summary(self, output):
        """Same projection as Shop.order_summary without needing a local DB."""
        if not output.get("ok"):
            return copy.deepcopy(output)
        fields = ("item_id", "product_id", "name", "option", "amount", "status", "qty")
        items = output.get("items") or []
        return {
            "ok": True,
            "order_id": output["order_id"],
            "status": output["status"],
            "items": [{key: copy.deepcopy(item[key]) for key in fields if key in item} for item in items],
        }


def create_shop(base, customer_id, db_patch=None, faults=None, emit=None, reference_date=None):
    """Factory: SHOP_API_URL selects HttpShop; otherwise mock Shop (default)."""
    api_url = os.environ.get("SHOP_API_URL", "").strip()
    if api_url:
        return HttpShop(api_url, customer_id, reference_date=reference_date, emit=emit)
    return Shop(base, customer_id, db_patch=db_patch, faults=faults, emit=emit, reference_date=reference_date)
