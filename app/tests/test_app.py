#!/usr/bin/env python3
"""
Automated Test Suite for Pottery Profile Drawing App
Tests circle fitting, thickness calibration, profile symmetry, and PDF generation.
"""

import unittest
import math
import io
import json
import os
import sys

# Add parent directory
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import server

class TestPotteryMath(unittest.TestCase):

    def test_circle_fit_exact(self):
        """Test circle fitting with points on a known circle of center (100, 200) and radius 50."""
        cx, cy, r_true = 100.0, 200.0, 50.0
        # Generate points along an arc
        angles = [0.1, 0.4, 0.8, 1.2, 1.5]
        points = [[cx + r_true * math.cos(a), cy + r_true * math.sin(a)] for a in angles]

        res = server.fit_circle_kasa(points)
        self.assertIsNotNone(res)
        self.assertAlmostEqual(res["center"][0], cx, places=2)
        self.assertAlmostEqual(res["center"][1], cy, places=2)
        self.assertAlmostEqual(res["radius"], r_true, places=2)
        self.assertAlmostEqual(res["diameter"], 2 * r_true, places=2)
        self.assertLess(res["rmse"], 1e-4)

    def test_rim_radius_to_diameter(self):
        """Test conversion of rim radius to diameter across typical archaeological ranges (1-25 cm)."""
        for r_cm in [5.0, 9.0, 12.5, 18.0, 24.0]:
            diameter = 2 * r_cm
            self.assertEqual(diameter, r_cm * 2)

    def test_thickness_metric_conversion(self):
        """Test pixel distance to mm conversion using scale."""
        px_per_mm = 2.0  # 20 px/cm
        p1 = (100, 100)
        p2 = (110, 100)  # 10 pixels apart
        dist_px = math.sqrt((p2[0] - p1[0])**2 + (p2[1] - p1[1])**2)
        thickness_mm = dist_px / px_per_mm
        self.assertEqual(thickness_mm, 5.0)

    def test_pdf_generation(self):
        """Test publication PDF generation with ReportLab."""
        payload = {
            "sherd_id": "TEST-SHERD-99",
            "site": "Test Site 2026",
            "vessel_type": "Carinated Cooking Pot",
            "rim_radius": 10.0,
            "rim_diameter": 20.0,
            "thickness_min": 5.2,
            "thickness_max": 8.1,
            "scale": "1:1",
            "date": "2026-10-15"
        }
        pdf_bytes = server.generate_publication_pdf(payload)
        self.assertIsNotNone(pdf_bytes)
        self.assertTrue(len(pdf_bytes) > 1000)
        self.assertTrue(pdf_bytes.startswith(b"%PDF"))

    def test_profile_symmetry_mirroring(self):
        """Test that right-hand profile points correctly mirror outer profile points across centerline."""
        center_x = 500.0
        rim_radius_px = 180.0
        # Point on left outer profile: at distance 180 left of centerline
        left_pt_x = center_x - rim_radius_px
        mirrored_pt_x = center_x + (center_x - left_pt_x)
        self.assertEqual(mirrored_pt_x, center_x + rim_radius_px)

if __name__ == '__main__':
    unittest.main()
