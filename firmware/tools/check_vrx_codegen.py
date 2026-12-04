#!/usr/bin/env python3
"""Check timing-critical VRX code placement and D32 load selection in the ELF.

Run after linking with the toolchain's objdump. Source attributes alone do not
prove placement: a compiler may inline an IRAM function into a flash caller.
The aligned D32 fast path must use word loads, not a byte-copy round trip
through the stack. This checks generated code, not RF reception or throughput.
"""
from __future__ import annotations

import argparse
import re
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

IRAM_START = 0x40800000
IRAM_END = 0x40820000  # the following RF aperture is reserved for DMA/pictures
BLOCK_MAX_BYTES = 4096


@dataclass(frozen=True)
class Symbol:
    name: str
    address: int
    size: int
    section: str


def functions(table: str) -> list[Symbol]:
    found = []
    for line in table.splitlines():
        fields = line.split()
        if len(fields) < 6 or 'F' not in fields[1:-3]:
            continue
        try:
            found.append(Symbol(fields[-1], int(fields[0], 16),
                                int(fields[-2], 16), fields[-3]))
        except ValueError:
            continue
    return found


def matching(symbols: list[Symbol], name: str) -> list[Symbol]:
    return [s for s in symbols if s.name == name or s.name.startswith(name + '.')]


def instructions(disassembly: str, name: str) -> list[str]:
    """Return mnemonics only, so comments/addresses cannot match load names."""
    active = False
    result = []
    for line in disassembly.splitlines():
        header = re.match(r'^\s*[0-9a-fA-F]+\s+<([^>]+)>:', line)
        if header:
            active = header.group(1) == name
            continue
        if not active:
            continue
        insn = re.match(r'^\s*[0-9a-fA-F]+:\s+(?:[0-9a-fA-F]{2,8}\s+)+([a-z][a-z0-9_.]*)\b', line)
        if insn:
            result.append(insn.group(1))
    return result


def check(table: str, disassembly: str) -> list[str]:
    symbols = functions(table)
    failures = []
    blocks = matching(symbols, 'vf_block_p8')
    if not blocks:
        failures.append('vf_block_p8 has no linked function: it may have been inlined into flash')
    for symbol in blocks:
        if not (IRAM_START <= symbol.address and
                symbol.address + symbol.size <= IRAM_END):
            failures.append(f'{symbol.name} is outside VRX IRAM: 0x{symbol.address:08x} ({symbol.section})')
        if not (0 < symbol.size < BLOCK_MAX_BYTES):
            failures.append(f'{symbol.name} size {symbol.size} is outside the expected 1..{BLOCK_MAX_BYTES - 1} bytes')
    discriminators = matching(symbols, 'vf_disc_cvbs_aligned')
    if not discriminators:
        failures.append('vf_disc_cvbs_aligned has no linked function')
    for symbol in discriminators:
        if not (IRAM_START <= symbol.address and
                symbol.address + symbol.size <= IRAM_END):
            failures.append(f'{symbol.name} is outside VRX IRAM: 0x{symbol.address:08x} ({symbol.section})')
        code = instructions(disassembly, symbol.name)
        if not code:
            failures.append(f'{symbol.name} has no disassembly to inspect')
            continue
        # GNU objdump may print compressed instructions with or without c.*.
        word_loads = sum(m in ('lw', 'c.lw', 'lwsp', 'c.lwsp') for m in code)
        byte_moves = [m for m in code if m in ('lb', 'lbu', 'sb', 'c.lbu', 'c.sb')]
        if word_loads < 2:
            failures.append(f'{symbol.name} has {word_loads} word loads; at least two are required')
        if byte_moves:
            failures.append(f'{symbol.name} contains {len(byte_moves)} byte loads/stores; expected aligned word reads')
    return failures


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--elf', required=True, type=Path)
    parser.add_argument('--objdump', required=True, help='RISC-V objdump from the firmware toolchain')
    args = parser.parse_args(argv)
    try:
        table = subprocess.check_output([args.objdump, '--syms', str(args.elf)], text=True, stderr=subprocess.STDOUT)
        disassembly = subprocess.check_output([args.objdump, '-d', str(args.elf)], text=True, stderr=subprocess.STDOUT)
    except (OSError, subprocess.CalledProcessError) as error:
        print(f'VRX codegen check could not run: {error}', file=sys.stderr)
        return 2
    failures = check(table, disassembly)
    if failures:
        for failure in failures:
            print('FAIL: ' + failure, file=sys.stderr)
        return 1
    print('VRX codegen: vf_block_p8 is bounded in IRAM; D32 discriminator uses word loads without byte-copy spills')
    return 0


if __name__ == '__main__':
    sys.exit(main())
