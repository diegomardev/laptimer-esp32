#!/bin/sh
set -eu
# The downloadable source must match the readable source reviewed in GitHub.
python3 - <<'CHECK_SOURCE'
from pathlib import Path
from zipfile import ZipFile
with ZipFile('firmware-source-0.3.12.zip') as archive:
    for name in archive.namelist():
        assert archive.read(name) == (Path('firmware')/name).read_bytes(), name
CHECK_SOURCE
lt_source_dir=$(mktemp -d /tmp/laptimer-source.XXXXXX)
unzip -q firmware-source-0.3.12.zip -d "$lt_source_dir"
cd "$lt_source_dir"
lt_test_bin=$(mktemp /tmp/laptimer-engine.XXXXXX)
trap 'rm -f "$lt_test_bin"; rm -rf "$lt_source_dir"' EXIT
cc -std=c11 -g -Wall -Wextra -Wno-misleading-indentation -fsanitize=address,undefined \
  -Isrc/laptimer test/test_laptimer/test_engine.c \
  src/laptimer/lt_engine.c -o "$lt_test_bin"
ASAN_OPTIONS=detect_leaks=0 "$lt_test_bin"

cc -std=c11 -g -Wall -Wextra -Wno-misleading-indentation -fsanitize=address,undefined \
  -Isrc/laptimer test/test_laptimer/test_store.c \
  src/laptimer/lt_store.c -o "$lt_test_bin"
ASAN_OPTIONS=detect_leaks=0 "$lt_test_bin"

cc -std=c11 -g -Wall -Wextra -Wno-misleading-indentation -fsanitize=address,undefined \
  -Itest/test_gain/stubs -Isrc/laptimer \
  test/test_gain/test_gain.c src/laptimer/lt_gain.c -o "$lt_test_bin"
ASAN_OPTIONS=detect_leaks=0 "$lt_test_bin"

cc -std=c11 -g -Wall -Wextra -Wno-misleading-indentation -fsanitize=address,undefined \
  -Isrc/scan test/test_wifi_names/test_beacon.c -o "$lt_test_bin"
ASAN_OPTIONS=detect_leaks=0 "$lt_test_bin"

cc -std=c11 -g -Wall -Wextra -fsanitize=address,undefined \
  -Isrc/vrx test/test_vrx/test_mode.c src/vrx/vrx_mode.c -o "$lt_test_bin"
ASAN_OPTIONS=detect_leaks=0 "$lt_test_bin"
python3 -m unittest discover -s test/test_vrx -p 'test_*.py' -v
