#!/bin/sh
# Build the Raksha Buddy menu bar app — no Xcode required.
set -e
cd "$(dirname "$0")"
swiftc -O -o RakshaBuddy main.swift -framework AppKit -framework Foundation
echo "Built menu-bar/RakshaBuddy"
echo "Run it with: open menu-bar/RakshaBuddy   (daemon must be running: npm run daemon)"
