#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
"""Build C5 with the exact IDF/toolchain used by the independent video receiver.
Activate IDF's export.sh first. Only the pinned official ESP-DSP source is fetched.
"""
import argparse, os, shutil, subprocess, sys
from pathlib import Path

IDF_SHA='25fe69f946311abdaf9ad56591f25fedbc20ac98'
DSP_SHA='eedf2a50811195224f07f941250a99bf1368d69e'

def run(args,**kw):subprocess.run([str(x) for x in args],check=True,**kw)

def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument('--build-dir',default='build-c5-idf62');p.add_argument('--jobs',type=int,default=4)
 p.add_argument('--dsp-dir',type=Path,help='Existing official ESP-DSP 1.6.4 source; otherwise fetch pinned Git commit')
 args=p.parse_args();root=Path(__file__).resolve().parents[1]
 idf=Path(os.environ.get('IDF_PATH','')).resolve()
 if not (idf/'tools/idf.py').exists():raise SystemExit('Activate the pinned ESP-IDF export.sh first (IDF_PATH is missing).')
 head=subprocess.check_output(['git','-C',str(idf),'rev-parse','HEAD'],text=True).strip()
 if head!=IDF_SHA:raise SystemExit('Expected ESP-IDF '+IDF_SHA+'; found '+head)
 dsp=root/'components/espressif__esp-dsp'
 if not dsp.exists():
  dsp.parent.mkdir(parents=True,exist_ok=True)
  if args.dsp_dir:shutil.copytree(args.dsp_dir,dsp,ignore=shutil.ignore_patterns('.git','build','__pycache__'))
  else:
   run(['git','init',dsp]);run(['git','-C',dsp,'remote','add','origin','https://github.com/espressif/esp-dsp.git'])
   run(['git','-C',dsp,'fetch','--depth','1','origin',DSP_SHA]);run(['git','-C',dsp,'checkout','--detach','FETCH_HEAD'])
 if (dsp/'.git').exists():
  actual=subprocess.check_output(['git','-C',str(dsp),'rev-parse','HEAD'],text=True).strip()
  if actual!=DSP_SHA:raise SystemExit('ESP-DSP is not the pinned source: '+actual)
 # Same C++ header compatibility additions as the independent receiver.
 ekf=dsp/'modules/kalman/ekf/include/ekf.h'
 text=ekf.read_text();missing=[x for x in ['#include <string.h>','#include <cstring>','#include <cmath>'] if x not in text]
 if missing:ekf.write_text('\n'.join(missing)+'\n'+text)
 env={**os.environ,'IDF_COMPONENT_MANAGER':'0'}
 build=Path(args.build_dir);build=build if build.is_absolute() else root/build
 command=[sys.executable,idf/'tools/idf.py','-C',root,'-B',build,'-DIDF_TARGET=esp32c5','-DLAPTIMER_STANDALONE_IDF=1']
 run(command+['reconfigure'],env=env)
 run(['cmake','--build',build,'--parallel',args.jobs],env=env)
 objdump=shutil.which('riscv32-esp-elf-objdump')
 if not objdump:raise SystemExit('C5 objdump is missing; activate export.sh')
 run([sys.executable,root/'tools/check_vrx_codegen.py','--elf',build/'widscan58.elf','--objdump',objdump])
 out=build/'release';out.mkdir(exist_ok=True)
 for source,name in [('bootloader/bootloader.bin','bootloader.bin'),('partition_table/partition-table.bin','partitions.bin'),('widscan58.bin','firmware.bin'),('widscan58.elf','firmware.elf')]:shutil.copy2(build/source,out/name)
 print('Verified C5 release files: '+str(out))
if __name__=='__main__':main()
