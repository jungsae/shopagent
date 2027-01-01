import os
import unittest
from unittest.mock import patch

from shop.http_shop import HttpShop, create_shop, TOOL_ROUTES
from shop.tools import IRREVERSIBLE, SCOPES, Shop
from shop.shared import ROOT, load


BASE = load(ROOT / "data/shop_db.json")


class HttpShopSurfaceTests(unittest.TestCase):
    def test_tool_routes_cover_all_scoped_tools(self):
        scoped = {name for names in SCOPES.values() for name in names}
        self.assertEqual(scoped, set(TOOL_ROUTES))
        self.assertTrue(IRREVERSIBLE.issubset(scoped))

    def test_create_shop_defaults_to_mock(self):
        with patch.dict(os.environ, {}, clear=False):
            os.environ.pop("SHOP_API_URL", None)
            shop = create_shop(BASE, "C01")
        self.assertIsInstance(shop, Shop)

    def test_create_shop_uses_http_when_configured(self):
        with patch.dict(os.environ, {"SHOP_API_URL": "http://127.0.0.1:3000"}):
            shop = create_shop(BASE, "C01", reference_date="2026-10-22")
        self.assertIsInstance(shop, HttpShop)
        self.assertEqual(shop.base_url, "http://127.0.0.1:3000")
        self.assertEqual(shop.customer_id, "C01")
        self.assertEqual(shop.reference_date, "2026-10-22")
        self.assertEqual(shop.trace, [])

    def test_order_summary_projection(self):
        shop = HttpShop("http://example.invalid", "C01")
        summary = shop.order_summary({
            "ok": True,
            "order_id": "O001",
            "status": "결제완료",
            "items": [{"item_id": "O001-1", "product_id": "S01", "name": "코튼 티셔츠", "option": "M", "amount": 30000, "status": "주문", "extra": 1}],
        })
        self.assertEqual(summary["items"][0], {
            "item_id": "O001-1",
            "product_id": "S01",
            "name": "코튼 티셔츠",
            "option": "M",
            "amount": 30000,
            "status": "주문",
        })
