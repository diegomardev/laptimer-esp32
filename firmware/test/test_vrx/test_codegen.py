"""Guard the ELF checker against the old inlining/unaligned-copy regressions."""
from pathlib import Path
import importlib.util
import sys
import unittest
ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location('vrx_codegen', ROOT/'tools/check_vrx_codegen.py')
CODEGEN = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = CODEGEN
SPEC.loader.exec_module(CODEGEN)

TABLE = '''408043da l     F .iram0.text 00000352 vf_block_p8
40802dd2 l     F .iram0.text 00000030 vf_disc_cvbs_aligned.constprop.0
'''
GOOD = '''40802dd2 <vf_disc_cvbs_aligned.constprop.0>:
40802dde: 4118 lw a4,0(a0)
40802de0: 415c lw a5,4(a0)
40802dfa: 0609 addi a2,a2,2
40802dfe: 8082 ret
420193ae <vf_lines>:
420193ae: 00054783 lbu a5,0(a0)
'''

class CodegenGuard(unittest.TestCase):
 def test_valid_hot_path_and_unrelated_byte_loads(self):
  self.assertEqual(CODEGEN.check(TABLE+'40802e10 l     F .iram0.text 00000030 vf_disc_cvbs\n', GOOD+'40802e10 <vf_disc_cvbs>:\n40802e10: 00054783 lbu a5,0(a0)\n'), [])
 def test_old_fully_inlined_block_is_rejected(self):
  old = TABLE.replace('408043da l     F .iram0.text 00000352 vf_block_p8\n', '')
  self.assertTrue(any('inlined' in failure for failure in CODEGEN.check(old, GOOD)))
 def test_iram_attribute_lost_to_flash_or_oversized_function_is_rejected(self):
  for table in [TABLE.replace('408043da','420043da'), TABLE.replace('40802dd2','42002dd2'), TABLE.replace('00000352','00003000')]:
   self.assertTrue(CODEGEN.check(table, GOOD))
 def test_old_gcc14_byte_copy_round_trip_is_rejected(self):
  old = GOOD.replace('40802dfa: 0609 addi a2,a2,2','40802dfa: 00154783 lbu a5,1(a0)\n40802dfc: 00f10023 sb a5,0(sp)')
  self.assertTrue(any('byte loads/stores' in failure for failure in CODEGEN.check(TABLE, old)))
 def test_missing_word_load_or_missing_disassembly_is_rejected(self):
  for code in [GOOD.replace('40802de0: 415c lw a5,4(a0)',''), '']:
   self.assertTrue(CODEGEN.check(TABLE, code))
