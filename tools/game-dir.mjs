// Where DELTARUNE is installed: DELTARUNE_DIR, else Steam's usual place on this system.
import os from 'node:os';
import path from 'node:path';
export const gameDir=()=>process.env.DELTARUNE_DIR??(process.platform==='win32'?'C:/Program Files (x86)/Steam/steamapps/common/DELTARUNE':path.join(os.homedir(),'.local/share/Steam/steamapps/common/DELTARUNE'));
