/**
 * NutriAlert Zambia logo from the supplied SVG originals (public/brand).
 * The light or dark artwork follows the system colour scheme, like the rest of the admin.
 * Intrinsic width/height keep the layout stable while the file loads.
 * One accessible name per logo; pass `decorative` to hide a duplicate.
 */
const SIZE = { horizontal: [1504, 512], symbol: [512, 512] } as const;

export function BrandLogo({
  variant = 'horizontal',
  width,
  decorative = false,
  className,
}: {
  variant?: keyof typeof SIZE;
  width: number;
  decorative?: boolean;
  className?: string;
}) {
  const [w, h] = SIZE[variant];
  const height = Math.round((width * h) / w);
  const light = variant === 'symbol' ? '/brand/symbol.svg' : '/brand/horizontal-light.svg';
  const dark = variant === 'symbol' ? '/brand/symbol.svg' : '/brand/horizontal-dark.svg';
  return (
    <picture className={['brand-logo', className].filter(Boolean).join(' ')} aria-hidden={decorative || undefined}>
      <source media="(prefers-color-scheme: dark)" srcSet={dark} width={width} height={height} />
      <img src={light} width={width} height={height} alt={decorative ? '' : 'NutriAlert Zambia'} decoding="async" />
    </picture>
  );
}
