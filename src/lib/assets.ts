/** 图片素材都在 public/<dir>/<名字>.png，来自 PRTS */
export const asset = (dir: 'avatars' | 'items' | 'covenants' | 'icons' | 'maps', name: string) =>
  `/${dir}/${encodeURIComponent(name)}.png`;
