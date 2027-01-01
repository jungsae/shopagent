#!/usr/bin/env python3
"""Compare mock Shop outputs with HttpShop against a running API + seeded DB."""

from __future__ import annotations

import copy
import json
import os
import sys
import types
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

# Avoid kotest import from shop.shared when running outside the project venv.
shared = types.ModuleType("shop.shared")
shared.REFERENCE_DATE = "2026-10-22"
shared.ROOT = ROOT

def patched(base, patch):
    result = copy.deepcopy(base)
    for key, value in patch.items():
        result[key] = patched(result.get(key, {}), value) if isinstance(value, dict) else copy.deepcopy(value)
    return result

def leaves(value, prefix=""):
    if isinstance(value, dict):
        return {path: item for key, item in value.items() for path, item in leaves(item, prefix + ("." if prefix else "") + key).items()}
    return {prefix: value}

shared.patched = patched
shared.leaves = leaves
sys.modules["shop.shared"] = shared
sys.modules.setdefault("shop", types.ModuleType("shop")).__path__ = [str(ROOT / "shop")]

import importlib.util

spec = importlib.util.spec_from_file_location("shop.tools", ROOT / "shop" / "tools.py")
tools = importlib.util.module_from_spec(spec)
sys.modules["shop.tools"] = tools
spec.loader.exec_module(tools)

spec2 = importlib.util.spec_from_file_location("shop.http_shop", ROOT / "shop" / "http_shop.py")
http_shop_mod = importlib.util.module_from_spec(spec2)
sys.modules["shop.http_shop"] = http_shop_mod
spec2.loader.exec_module(http_shop_mod)

Shop = tools.Shop
HttpShop = http_shop_mod.HttpShop

BASE = json.loads((ROOT / "data" / "shop_db.json").read_text(encoding="utf-8"))
API = os.environ.get("SHOP_API_URL", "http://127.0.0.1:3000")
CUSTOMER = "C01"
REF = BASE.get("reference_date", "2026-10-22")


def reseed():
    import subprocess
    subprocess.check_call(["npm", "run", "seed"], cwd=str(ROOT / "backend"), stdout=subprocess.DEVNULL)


def compare(name, mock_out, api_out):
    if mock_out == api_out:
        print(f"PASS {name}")
        return True
    print(f"FAIL {name}")
    print(" mock:", json.dumps(mock_out, ensure_ascii=False)[:500])
    print(" api :", json.dumps(api_out, ensure_ascii=False)[:500])
    return False


def main():
    reseed()
    mock = Shop(BASE, CUSTOMER, reference_date=REF)
    api = HttpShop(API, CUSTOMER, reference_date=REF)

    cases = [
        ("search_products", {"query": "티셔츠"}),
        ("get_product", {"product_id": "S01"}),
        ("check_stock", {"product_id": "S01", "option": "M"}),
        ("get_reviews", {"product_id": "S01"}),
        ("list_orders", {}),
        ("get_order", {"order_id": "O001"}),
        ("track_shipment", {"order_id": "O001"}),
        ("check_cancel_items", {"order_id": "O001", "item_ids": ["O001-1"]}),
        ("check_refund_eligibility", {"order_id": "O004", "reason": "단순변심"}),
        ("get_payment", {"order_id": "O001"}),
        ("get_refund_status", {"order_id": "O001"}),
        ("list_payment_methods", {}),
        ("search_faq", {"query": "영수증"}),
        ("get_policy", {"policy_id": "P01"}),
    ]

    failed = 0
    for name, args in cases:
        mock_out = getattr(mock, name)(**args)
        api_out = api.invoke(name, args, turn=0)
        if not compare(name, mock_out, api_out):
            failed += 1

    # confirmation cards
    for action, arguments in [
        ("cancel_order", {"order_id": "O001"}),
        ("cancel_items", {"order_id": "O001", "item_ids": ["O001-1"]}),
        ("request_refund", {"order_id": "O004", "reason": "단순변심"}),
        ("request_exchange", {"order_id": "O004", "option": "L", "reason": "단순변심"}),
        ("change_shipping_address", {"order_id": "O001", "address": "새 주소"}),
        ("schedule_return_pickup", {"order_id": "O005", "pickup_date": "2026-10-25"}),
    ]:
        # O005 may not be in returnable state; still compare messages
        mock_card = mock.confirmation_card(action, arguments)
        api_card = api.confirmation_card(action, arguments)
        if not compare(f"confirmation_card:{action}", mock_card, api_card):
            failed += 1

    # policy_context
    for node in ("order_delivery", "refund_exchange", "payment", "qna", "human", "product"):
        if not compare(f"policy_context:{node}", mock.policy_context(node), api.policy_context(node)):
            failed += 1

    # mutating parity on isolated copies / reseed between pairs
    mutations = [
        ("change_shipping_address", {"order_id": "O001", "address": "서울시 패리티구 1"}),
        ("cancel_order", {"order_id": "O002"}),
        ("cancel_items", {"order_id": "O008", "item_ids": ["O008-2"]}),
        ("request_refund", {"order_id": "O004", "reason": "단순변심"}),
        ("request_exchange", {"order_id": "O004", "option": "L", "reason": "상품불량"}),
        ("issue_receipt", {"order_id": "O001"}),
        ("escalate_to_human", {"reason": "도움", "summary": "요약입니다"}),
    ]
    for name, args in mutations:
        reseed()
        mock = Shop(BASE, CUSTOMER, reference_date=REF)
        api = HttpShop(API, CUSTOMER, reference_date=REF)
        mock_out = mock.invoke(name, args, turn=1)
        api_out = api.invoke(name, args, turn=1, tool_call_id=f"parity-{name}")
        # ticket_id depends on escalation table identity; compare without it for escalate
        if name == "escalate_to_human" and mock_out.get("ok") and api_out.get("ok"):
            mock_out = {**mock_out, "ticket_id": "H-X"}
            api_out = {**api_out, "ticket_id": "H-X"}
        if not compare(f"mutate:{name}", mock_out, api_out):
            failed += 1

    # schedule pickup after refund
    reseed()
    mock = Shop(BASE, CUSTOMER, reference_date=REF)
    api = HttpShop(API, CUSTOMER, reference_date=REF)
    mock.invoke("request_refund", {"order_id": "O004", "reason": "상품불량"}, turn=1)
    api.invoke("request_refund", {"order_id": "O004", "reason": "상품불량"}, turn=1, tool_call_id="pre-pickup")
    mock_out = mock.invoke("schedule_return_pickup", {"order_id": "O004", "pickup_date": "2026-10-25"}, turn=2)
    api_out = api.invoke("schedule_return_pickup", {"order_id": "O004", "pickup_date": "2026-10-25"}, turn=2, tool_call_id="pickup")
    if not compare("mutate:schedule_return_pickup", mock_out, api_out):
        failed += 1

    print("RESULT", "OK" if failed == 0 else f"FAILED {failed}")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
