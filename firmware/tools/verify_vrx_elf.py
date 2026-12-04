# SPDX-License-Identifier: GPL-3.0-only
# PlatformIO post-link guard; an attribute in C source is not proof of IRAM placement.
Import("env")
from pathlib import Path
import subprocess,sys

def verify_vrx(target,source,env):
    elf=str(target[0].get_abspath())
    # PlatformIO uses esptool as OBJCOPY for ESP-IDF; locate the RISC-V
    # inspection tool independently instead of deriving it from OBJCOPY.
    objdump=env.WhereIs("riscv32-esp-elf-objdump")
    if not objdump:
        package=env.PioPlatform().get_package_dir("toolchain-riscv32-esp")
        candidates=list((Path(package)/"bin").glob("riscv32-esp-elf-objdump*")) if package else []
        objdump=next((str(path) for path in candidates if path.is_file()),None)
    if not objdump:raise RuntimeError("The C5 objdump tool is required for the VRX code-generation guard")
    check=Path(env.subst("$PROJECT_DIR"))/"tools/check_vrx_codegen.py"
    subprocess.run([sys.executable,str(check),"--elf",elf,"--objdump",objdump],check=True)
env.AddPostAction("$BUILD_DIR/${PROGNAME}.elf",verify_vrx)
