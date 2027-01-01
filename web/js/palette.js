// NetHack's 16 colours, repainted; and one mood per dungeon branch.
export const NHC = [0x3a3558, 0xd0303a, 0x2f9a5c, 0x99633a, 0x3565e0, 0xb23fb8, 0x27b0b0, 0xa9a7b8,
  0x8d8a9e, 0xf57c2c, 0x86dd4c, 0xf8d24e, 0x5fb0ff, 0xf673d6, 0x86f3ea, 0xf7f1e4];
export const css = c => '#' + c.toString(16).padStart(6, '0');

// floor a/b: tile colours, line: grout and ornament, wall/cap/trim, void: abyss gradient, key: main light, shade: shadow tint, mote: drifting particles
const T = (o) => ({ pattern: 'greek', mote: 0xffa040, moteN: 60, ...o });
export const THEMES = {
  dungeon: T({ floor: 0x3c7a76, floorB: 0x2a5866, line: 0x122631, orn: 0xd9ac4c, wall: 0x46607c, cap: 0x84b4b0, trim: 0xd8b45a, path: 0x4b5f66, void0: 0x081418, void1: 0x123237, key: 0xfff0cc, shade: 0x2c3a78, fire: 0xff9038, mote: 0x7dffc0 }),
  mines: T({ floor: 0x7a5a3c, floorB: 0x63462f, line: 0x2b1a12, orn: 0xe0a050, wall: 0x6e4e38, cap: 0xb08a5c, trim: 0xf0b040, path: 0x6b5038, void0: 0x120a06, void1: 0x352013, key: 0xffe2b0, shade: 0x4a2a5c, fire: 0xffa030, pattern: 'rough', mote: 0xffc060 }),
  sokoban: T({ floor: 0x5a6f9c, floorB: 0x47598a, line: 0x1b2246, orn: 0xf2d070, wall: 0x54659a, cap: 0x9db4e0, trim: 0xf4d67a, path: 0x51608c, void0: 0x070a1c, void1: 0x1a2656, key: 0xf4f0ff, shade: 0x33207a, fire: 0x80c8ff, pattern: 'diamond', mote: 0xa0c8ff }),
  quest: T({ floor: 0x6d4f86, floorB: 0x583e72, line: 0x24143a, orn: 0xffcf6a, wall: 0x6a4c84, cap: 0xb48fd0, trim: 0xffd070, path: 0x5f4878, void0: 0x0f0718, void1: 0x34184a, key: 0xffe8d8, shade: 0x2a1c70, fire: 0xff70c0, pattern: 'diamond', mote: 0xff90e0 }),
  knox: T({ floor: 0x8a7434, floorB: 0x6f5c2a, line: 0x2c2210, orn: 0xffe27a, wall: 0x7d6a38, cap: 0xd8b85a, trim: 0xfff0a0, path: 0x6f5f38, void0: 0x120d04, void1: 0x3a2c0c, key: 0xfff2c0, shade: 0x5a2a50, fire: 0xffc040, mote: 0xffe070 }),
  gehennom: T({ floor: 0x7c3433, floorB: 0x642628, line: 0x270c12, orn: 0xff9a3c, wall: 0x6b2c34, cap: 0xb8514a, trim: 0xffa040, path: 0x5e2c30, void0: 0x1a0406, void1: 0x5c1410, key: 0xffd8b0, shade: 0x3a1050, fire: 0xff5820, pattern: 'cracked', mote: 0xff7030, moteN: 140 }),
  tower: T({ floor: 0x4c4664, floorB: 0x3b3652, line: 0x171226, orn: 0xd04a68, wall: 0x4a4462, cap: 0x8a82ac, trim: 0xe05070, path: 0x454060, void0: 0x08060f, void1: 0x241a3c, key: 0xe8e4ff, shade: 0x301860, fire: 0xff4060, mote: 0xd06090 }),
  swamp: T({ floor: 0x4f6a36, floorB: 0x3e562c, line: 0x182310, orn: 0xc0e060, wall: 0x4c6238, cap: 0x8fae5a, trim: 0xd0f070, path: 0x4a5c36, void0: 0x080f06, void1: 0x20350f, key: 0xf0ffc8, shade: 0x203a60, fire: 0xa0ff50, pattern: 'rough', mote: 0xb0ff60 }),
  castle: T({ floor: 0x5b6474, floorB: 0x4a5262, line: 0x1b1f2b, orn: 0xe8c060, wall: 0x5d6576, cap: 0xa8b2c4, trim: 0xf0cc70, path: 0x525a6a, void0: 0x060a12, void1: 0x162a44, key: 0xfff4dc, shade: 0x2a2c70, fire: 0xffa848, mote: 0xffd090 }),
  astral: T({ floor: 0xd9c896, floorB: 0xc4b080, line: 0x6a5434, orn: 0xfff6c8, wall: 0xc8b88c, cap: 0xfff0c0, trim: 0xffffff, path: 0xbfae84, void0: 0x3a5a8c, void1: 0xf0c890, key: 0xfffbe8, shade: 0x8a5a9c, fire: 0xfff0a0, mote: 0xffffff, moteN: 120 }),
  plane: T({ floor: 0x4c5f8f, floorB: 0x3f4f7c, line: 0x151d3a, orn: 0xa0e0ff, wall: 0x4e6090, cap: 0x9ab8ec, trim: 0xc0f0ff, path: 0x4a5a88, void0: 0x0a1230, void1: 0x3a5aa0, key: 0xf4fbff, shade: 0x2a2080, fire: 0x80e0ff, mote: 0xc0f0ff, moteN: 100 }),
  rogue: T({ floor: 0x3a3a3a, floorB: 0x303030, line: 0x101010, orn: 0x60e060, wall: 0x3e4a3e, cap: 0x60a060, trim: 0x80ff80, path: 0x384038, void0: 0x020402, void1: 0x0a1c0a, key: 0xe0ffe0, shade: 0x103018, fire: 0x60ff60, mote: 0x60ff60 }),
};
export function themeFor(l) {
  const f = l.flags;
  if (f & 0x800) return 'astral'; if (f & 0x20) return f & 0x4000 ? 'gehennom' : f & 0x8000 ? 'mines' : 'plane';
  if (f & 0x40) return 'tower'; if (f & 0x100) return 'swamp'; if (f & 0x1) return 'gehennom'; if (f & 0x2) return 'mines'; if (f & 0x4) return 'sokoban';
  if (f & 0x8) return 'quest'; if (f & 0x10) return 'knox'; if (f & 0x200) return 'rogue'; if (f & 0x480) return 'castle'; return 'dungeon';
}
