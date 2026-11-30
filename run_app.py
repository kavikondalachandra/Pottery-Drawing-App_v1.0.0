#!/usr/bin/env python3
"""
Pottery Profile Drawing App - Launcher
Starts the local server and launches your browser.
If server encounters an issue, it automatically opens the standalone HTML app.
"""

import os
import sys
import webbrowser

def main():
    base_dir = os.path.dirname(os.path.abspath(__file__))
    standalone_path = os.path.join(base_dir, 'pottery_profile_app.html').replace('\\', '/')

    print("=" * 60)
    print("  POTTERY PROFILE ARCH-DRAW APPLICATION")
    print("  Ceramic Technical Drawing & Metric Reconstruction System")
    print("=" * 60)

    try:
        sys.path.insert(0, os.path.join(base_dir, 'app'))
        import server
        server.start_server(open_browser=True)
    except Exception as e:
        print(f"Server notice: {e}")
        print(f"Opening standalone app: file:///{standalone_path}")
        webbrowser.open(f"file:///{standalone_path}")

if __name__ == "__main__":
    main()
