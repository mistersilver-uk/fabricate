const ga = (from, to) =>
  Array.from({ length: to - from + 1 }, (_, i) => `GA${String(from + i).padStart(2, '0')}`);

/**
 * The gathering rows in walk order: the mode cards, the settings and check tabs, the
 * switched-off rows, then the upgrade rows, led by the rows that show a system awaiting its
 * upgrade, recorded before the world is upgraded, the routed tier ids and Assign rows, whose reloads
 * elect Hedgerow's mode, the Progressive events rows, and last the progressive results row.
 */
export const GATHERING_WALK = [
  ...ga(1, 5),
  ...ga(39, 65).toSpliced(21, 0, 'GA82', 'GA83', 'GA84', 'GA94'),
  ...ga(85, 87)
    .toSpliced(
      0,
      0,
      'GA96',
      'GA150',
      'GA151',
      'GA105',
      'GA99',
      'GA100',
      'GA101',
      'GA112',
      'GA118',
      'GA124',
      'GA119',
      'GA103',
      'GA108',
      'GA111',
      'GA113',
      'GA06',
      'GA68',
      'GA66'
    )
    .concat('GA67', 'GA69', 'GA117'),
  ...ga(75, 81).toSpliced(7, 0, 'GA38', ...ga(70, 74), ...ga(121, 123), 'GA92', 'GA93', 'GA97'),
  ...ga(9, 17),
  ...ga(19, 21),
  'GA07',
  'GA08',
  'GA18',
  'GA36',
  'GA22',
  'GA37',
  ...ga(23, 34),
  'GA106',
  'GA107',
  'GA109',
  'GA110',
  'GA114',
  'GA115',
  'GA116',
  'GA120',
  'GA128',
  'GA125',
  'GA129',
  'GA126',
  'GA140',
  'GA141',
  'GA142',
  'GA143',
  'GA145',
  'GA127',
  'GA146',
  'GA147',
  'GA35',
];
