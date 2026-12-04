"""Production D32 sync acquisition with short DMA windows and bounded buffers."""
from pathlib import Path
import shutil, subprocess, tempfile, unittest
ROOT=Path(__file__).resolve().parents[2]

@unittest.skipUnless(shutil.which('cc'), 'Host C compiler required')
class SyntheticCapture(unittest.TestCase):
 def test_pal_ntsc_horizontal_sync_all_resolutions_and_block_phases(self):
  with tempfile.TemporaryDirectory() as tmp:
   binary=Path(tmp)/'sync'
   subprocess.run(['cc','-std=gnu11','-O2','-Wall','-Werror','-Wno-unused-function','-I'+str(ROOT/'src/vrx'),str(ROOT/'test/test_vrx/fixtures/synthetic_sync.c'),'-lm','-o',str(binary)],check=True)
   subprocess.run([str(binary)],check=True)

 def test_shared_video_modules_match_the_working_independent_reference(self):
  import json,hashlib
  reference=json.loads((ROOT/'test/test_vrx/fixtures/standalone-0.3.0.json').read_text())
  for name,expected in reference['files'].items():
   self.assertEqual(hashlib.sha256((ROOT/'src/vrx'/name).read_bytes()).hexdigest(),expected,name)
