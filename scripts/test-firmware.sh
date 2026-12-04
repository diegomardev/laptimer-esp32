#!/bin/sh
set -eu
if [ ! -f firmware/src/laptimer/lt_engine.c ]; then
  unzip -q firmware-source-0.3.4.zip -d firmware
fi
lt_test_bin=$(mktemp /tmp/laptimer-engine.XXXXXX)
trap 'rm -f "$lt_test_bin"' EXIT
cc -std=c11 -g -Wall -Wextra -Wno-misleading-indentation -fsanitize=address,undefined \
  -Ifirmware/src/laptimer firmware/test/test_laptimer/test_engine.c \
  firmware/src/laptimer/lt_engine.c -o "$lt_test_bin"
ASAN_OPTIONS=detect_leaks=0 "$lt_test_bin"

cc -std=c11 -g -Wall -Wextra -Wno-misleading-indentation -fsanitize=address,undefined \
  -Ifirmware/src/laptimer firmware/test/test_laptimer/test_store.c \
  firmware/src/laptimer/lt_store.c -o "$lt_test_bin"
ASAN_OPTIONS=detect_leaks=0 "$lt_test_bin"

cc -std=c11 -g -Wall -Wextra -Wno-misleading-indentation -fsanitize=address,undefined \
  -Ifirmware/test/test_gain/stubs -Ifirmware/src/laptimer \
  firmware/test/test_gain/test_gain.c firmware/src/laptimer/lt_gain.c -o "$lt_test_bin"
ASAN_OPTIONS=detect_leaks=0 "$lt_test_bin"

cc -std=c11 -g -Wall -Wextra -Wno-misleading-indentation -fsanitize=address,undefined \
  -Ifirmware/src/scan firmware/test/test_wifi_names/test_beacon.c -o "$lt_test_bin"
ASAN_OPTIONS=detect_leaks=0 "$lt_test_bin"
