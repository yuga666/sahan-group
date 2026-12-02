/* The 28 hero photographs, in dive order. Picture k holds picture k+1 at half size in its exact middle;
   the last holds the first. A picture marked `soft: true` lets the next one dissolve in over a wide soft
   edge instead of a hairline one (dive-math SOFT_EDGE): the Kaze restaurant run (owner request 2 Dec 2026,
   from the owner's own photos) sits between The Hills and The Jetty this way, with no stop in the dive.
   Most files are served by the images.higgs.ai proxy; '/…' files (the Kaze photos) are square WebPs on this
   site in 512/1024/2048 sizes (see pictureUrl). */
export const PROXY = 'https://images.higgs.ai/?default=1&output=webp&url=';
export const ORIGIN = 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/';
export const QUALITY = { 512: 72, 1024: 80, 2048: 78, 4096: 74 };

/* Pictures served from this site ('/…' paths) come in 512/1024/2048 widths; 2048 stands in for 4096. */
export function pictureUrl(file, w) {
  if (file.startsWith('/')) return `${file}-${Math.min(w, 2048)}.webp`;
  return PROXY + encodeURIComponent(ORIGIN + file) + '&w=' + w + '&q=' + QUALITY[w];
}

/* water: { top, half, widen } as fractions — see docs/HERO-SPEC.md §2 "Still water breathes". */
export const PICTURES = [
  { file: 'hf_20261127_103446_39e5a1bc-2fa3-48d5-aca2-a97e1a815f3c.c4e94cc146d2bd7587499732b90e3a48c6e6bf4eda81f4b94c1fbc11d1091133.png', title: 'Open Water', line: 'The city on the horizon', height: 3, water: { top: 0.59, half: 1.0, widen: 0.0 } },
  { file: 'hf_20261127_103440_b28d0ac0-0910-4f65-b668-d4bead225635.ae3366e27f4bd0f5691e803b2db940b2de607c9ef66debcc00a132d3439c68eb.png', title: 'The Bay', line: 'Skyline at golden hour', height: 14, water: { top: 0.675, half: 1.0, widen: 0.0 } },
  { file: 'hf_20261127_103431_99a9afa1-01cb-4840-aad7-826a42cbdca4.8d2575e36404ef67ab4c740df8fab43a4ab592e17fa60c5f0c61754a92151584.png', title: 'The Waterfront', line: 'Riverside promenade', height: 46, water: { top: 0.835, half: 1.0, widen: 0.0 } },
  { file: 'hf_20261127_103423_26f27d31-ec6d-43d8-9693-74718fc3dc21.c0e8028a5e1a7932c7d5716afd6e325b214bf37e613ee9d7f902fdcbb1804e27.png', title: 'The Tower', line: 'Where the city meets the sky', height: 150 },
  { file: 'hf_20261127_103415_609887b7-dde0-4583-a14b-ba58b7be63c7.449711641320bf42bdb79b0f42f47568b22911a3dcf154028de8af86e34eb3ae.png', title: 'The Crown', line: 'A rooftop terrace above the city', height: 234 },
  { file: 'hf_20261127_103409_1673393f-ca7b-43a8-9cc5-d94b67b36524.f72ce73207e157336b216f5620f437129ee5502d0bc4f8f82c28ac20f49ba471.png', title: 'Infinity Pool', line: 'Still water, golden light', height: 212, water: { top: 0.735, half: 0.24, widen: 1.05 } },
  { file: 'hf_20261127_102504_9eb4d1f7-b5ce-4c86-b953-9b9d9f4c1b26.0bdd8a1a3b8a34791211c38c9187ba9813ba6709dd31009cb92053db315871e8.png', title: 'Pool Pavilion', line: 'Sliding glass front', height: 212 },
  { file: 'hf_20261127_103401_c60a4fd1-b56c-4e70-b4ec-8f8d10eb5e78.6ba8af55c6b59d1142294bddb1b26efc7ab3b08b08db4339f8a65038553bf88e.png', title: 'Sky Lounge', line: 'Double-aspect living', height: 212 },
  { file: 'hf_20261127_103353_3d928954-7c51-4e5b-b69c-53a088732844.9291bd559803c3f14e9454d749180306ef620f1a8ecdb260d2c3c201a1647d3f.png', title: 'Travertine Portal', line: 'Lounge to dining', height: 212 },
  { file: 'hf_20261127_103346_2f9425fe-8f9f-4fcc-92c8-ff52e32a0fc5.b2d601c7813d50e33abe2983722ed2d3db7855a5495cd29c62c7b30975826580.png', title: 'Dining Room', line: 'A table for twelve', height: 212 },
  { file: 'hf_20261127_103341_d3c9bbae-afb7-4858-9d45-0d2966f5a494.77e889da7fa02ef020ce490799f7c168d77b41a7539742dfbf83355dbeee3329.png', title: 'Bronze Doors', line: 'Dining to gallery', height: 212 },
  { file: 'hf_20261127_103334_00750ec4-99ed-4b5e-a538-550060a67502.041b258acf4a373dfbe53c5ac44a654dcd80383d29c7939abf345519b40901ad.png', title: 'The Gallery', line: 'Art corridor', height: 212 },
  { file: 'hf_20261127_103328_5a5f7ff9-f244-4e6d-9875-728ec5388c05.0cb20612a8c336cb197200088b1c3589f7fb6b522fa6355201a35a5516983d1f.png', title: 'Library Door', line: 'Bronze-edged stone', height: 212 },
  { file: 'hf_20261127_103321_c14b5a5c-82b6-48a0-89d6-7f84708e7e04.aa8d0acc27b9dae373c13c542bed30a5aaaa5b69332244d10208d0fc60c47c49.png', title: 'The Library', line: 'Walnut shelving', height: 212 },
  { file: 'hf_20261127_103315_e3640c3e-4a2e-4e6f-8254-16efdc1ff463.8716d8af271b7f31ae7de1345b2a7df5c90defc08410746e44b3bab85ce1bab1.png', title: 'Suite Door', line: 'Library to suite', height: 212 },
  { file: 'hf_20261127_103307_a41621af-980c-4180-9232-e2fd9e3119e0.ed3c1bda28948abd99586c0602520bb8ad8cb91ae00aa2bba1f0ee631ba086dd.png', title: 'Primary Suite', line: 'West-facing bedroom', height: 212 },
  { file: 'hf_20261127_103302_3256e3b1-c800-4a6c-95ad-eacaedc5b44b.6156a6d7066f14ce859f11559ab80dda1ee8d3b7ddbda19f96d7a60076e9e765.png', title: 'The Balcony', line: 'Open to the valley', height: 212 },
  { file: 'hf_20261127_103255_4a21f703-5572-4505-aaba-5ab6333c00d9.27ef53e9b4199e349b17d9325b049ee646599e1fd6fa536185a6e09107a7c32a.png', title: 'The Valley', line: 'Hills beyond the river', height: 204 },
  { file: 'hf_20261127_103249_5386266d-8f7e-4c97-94fc-b062cefcfa59.8faffc69f496e4debdd710671edc619532e9d0ffcf0af30af5cb6d4527b1ad4f.png', title: 'The Hills', line: 'Vineyards and cypress', height: 168, soft: true },
  { file: '/assets/img/dive/kaze-paddy', title: 'Kaze · The Paddy Table', line: 'Lunch over the fields', height: 6, soft: true },
  { file: '/assets/img/dive/kaze-aerial', title: 'Kaze Restaurant & Pub', line: 'Three floors of timber and glass', height: 30, soft: true },
  { file: '/assets/img/dive/kaze-skybar', title: 'Sky Bar by Kaze', line: 'Under the glass roof', height: 14, soft: true },
  { file: '/assets/img/dive/kaze-lounge', title: 'Kaze · Rooftop Lounge', line: 'Lamplight after dark', height: 14, soft: true },
  { file: '/assets/img/dive/kaze-dining', title: 'Kaze · The Dining Room', line: 'Walnut and warm plaster', height: 6, soft: true },
  { file: 'hf_20261127_103127_bb602cee-b9e9-4d89-9923-d93125f25a0b.75fd6e7123b61ba4f43dd4548837cf87a5461c4262b8e910d0c0fc5a32b55060.png', title: 'The Jetty', line: 'Lantern-lit timber', height: 4 },
  { file: 'hf_20261127_103116_5b7a60c4-e3a1-4f13-82fc-37c5a6da17fd.afd28714cdcf654ce94fcc08e1f121975f0492bdcc64ee5e22f49a1d8c8ed594.png', title: 'Water Pavilion', line: 'Glass on the water', height: 3 },
  { file: 'hf_20261127_103107_57e9046f-b610-4bb7-9c04-b3913e47664c.b7fd69581b6795aa6e08d328111a4aa018e06a529704855abd447603fa5b6a41.png', title: 'Pavilion Lounge', line: 'Timber and linen', height: 3 },
  { file: 'hf_20261127_103100_88dafdaa-1c9d-4ecd-a103-c126598e53c1.64513799efced4d90c8377d5a497ba892f84b488a6851ee64127e6a07b6501ae.png', title: 'Sea Window', line: 'Open to the horizon', height: 3 },
];
