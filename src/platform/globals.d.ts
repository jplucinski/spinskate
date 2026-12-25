/** Present when the game runs as a Claude artifact, which asks for the sensors in its own way. */
interface ClaudePermissions {
  state(name: 'motion'): Promise<string>;
  request(names: 'motion'[]): Promise<unknown>;
}

interface Window {
  claude?: { use?(capability: 'permissions'): Promise<ClaudePermissions> };
}

/** Older Safari. */
declare var orientation: number | undefined;
