// Builds the portrait used on the podcast cover (founder and press pages) from a photo already on the site.
// Usage: node scripts/video-covers.mjs
import sharp from 'sharp';

const crop = { left: 130, top: 190, width: 760, height: 760 };
for (const size of [400, 760]) {
  const img = sharp('assets/img/airex-05-waiting-1500.webp').extract(crop).resize(size, size);
  await img.clone().avif({ quality: 55 }).toFile(`assets/img/cover-podcast-${size}.avif`);
  await img.clone().webp({ quality: 76 }).toFile(`assets/img/cover-podcast-${size}.webp`);
}
