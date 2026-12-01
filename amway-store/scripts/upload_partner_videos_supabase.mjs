import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';

const envPath = path.resolve('e:/NSquare/amway-store/.env.local');
const env = Object.fromEntries(
  fs
    .readFileSync(envPath, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
    .map((l) => l.split(/=(.*)/).slice(0, 2))
);

const url = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  console.error('Missing Supabase URL or Key in .env.local');
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });
const BUCKET = 'partner-media';
const MEDIA_DIR = path.resolve('e:/NSquare/amway-store/data/partner_media');
const CONFIG_PATH = path.resolve('e:/NSquare/amway-store/data/partner_config.json');

async function main() {
  // Ensure bucket exists when using service role
  const { data: buckets } = await supabase.storage.listBuckets();
  const exists = (buckets || []).some((b) => b.id === BUCKET);
  if (!exists) {
    const { error } = await supabase.storage.createBucket(BUCKET, { public: true });
    if (error) {
      console.error(
        `Cannot auto-create "${BUCKET}" bucket (${error.message}). Add SUPABASE_SERVICE_ROLE_KEY to .env.local or run supabase/add_partners_and_storage.sql in Supabase SQL Editor.`
      );
      process.exit(1);
    }
  }

  const files = fs.readdirSync(MEDIA_DIR).filter((f) => /\.(mp4|webm|mov|mp3|m4a|pdf)$/i.test(f));
  const uploadedUrls = {};

  for (const file of files) {
    const filePath = path.join(MEDIA_DIR, file);
    const buf = fs.readFileSync(filePath);
    console.log(`Uploading ${file} (${(buf.length / (1024 * 1024)).toFixed(1)} MB)...`);
    const { error } = await supabase.storage.from(BUCKET).upload(file, buf, {
      upsert: true,
      contentType: file.endsWith('.mp4') ? 'video/mp4' : 'application/octet-stream',
    });
    if (error) {
      console.error(`Failed ${file}:`, error.message);
      process.exit(1);
    }
    const { data: pub } = supabase.storage.from(BUCKET).getPublicUrl(file);
    uploadedUrls[`/api/partners/media/${file}`] = pub.publicUrl;
  }

  if (fs.existsSync(CONFIG_PATH)) {
    const cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    cfg.assets = (cfg.assets || []).map((a) => ({
      ...a,
      urlOrStoragePath: uploadedUrls[a.urlOrStoragePath] || a.urlOrStoragePath,
    }));
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2));
    console.log('Updated partner_config.json with Supabase CDN URLs!');
  }
}

main();
