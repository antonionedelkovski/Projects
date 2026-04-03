import * as fs from 'fs';
import * as path from 'path';

const REGISTRY_DIR = path.join(process.cwd(), '.ss-entities');
const SHARED_FILE = path.join(REGISTRY_DIR, 'shared.json');

export interface SharedEntities {
  department?: string;
  profile?: string;
  process?: string;
  timestamp: number;
}

export function writeSharedEntities(entities: SharedEntities): void {
  fs.mkdirSync(REGISTRY_DIR, { recursive: true });
  fs.writeFileSync(SHARED_FILE, JSON.stringify(entities, null, 2));
}

export function readSharedEntities(): SharedEntities | null {
  try {
    const data = fs.readFileSync(SHARED_FILE, 'utf-8');
    return JSON.parse(data);
  } catch {
    return null;
  }
}
