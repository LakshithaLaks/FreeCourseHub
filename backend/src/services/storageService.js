const { getSupabaseClient } = require('../config/supabase');

const BUCKETS = {
  STUDY_MATERIALS: 'study-materials',
  ASSIGNMENT_SUBMISSIONS: 'assignment-submissions',
  CERTIFICATES: 'certificates',
};

let bucketsReadyPromise = null;

/**
 * Ensures private Supabase Storage buckets exist without making any bucket public.
 */
async function ensurePrivateBuckets() {
  if (bucketsReadyPromise) {
    return bucketsReadyPromise;
  }

  bucketsReadyPromise = (async () => {
    const supabase = getSupabaseClient();
    const { data: existing, error: listErr } = await supabase.storage.listBuckets();
    if (listErr) {
      throw listErr;
    }

    const existingNames = new Set((existing || []).map((b) => b.name));
    for (const bucketName of Object.values(BUCKETS)) {
      if (!existingNames.has(bucketName)) {
        const { error: createErr } = await supabase.storage.createBucket(bucketName, {
          public: false,
          fileSizeLimit: 10 * 1024 * 1024, // 10 MB max
        });
        if (createErr && !String(createErr.message || '').toLowerCase().includes('already exists')) {
          throw createErr;
        }
      }
    }
  })().catch((err) => {
    bucketsReadyPromise = null;
    throw err;
  });

  return bucketsReadyPromise;
}

async function uploadBuffer(bucket, storagePath, buffer, contentType = 'application/pdf') {
  await ensurePrivateBuckets();
  const supabase = getSupabaseClient();
  const { error } = await supabase.storage.from(bucket).upload(storagePath, buffer, {
    contentType,
    upsert: true,
  });
  if (error) {
    throw error;
  }
  return storagePath;
}

async function downloadBuffer(bucket, storagePath) {
  await ensurePrivateBuckets();
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.storage.from(bucket).download(storagePath);
  if (error) {
    throw error;
  }
  const arrayBuffer = await data.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

async function createSignedUrl(bucket, storagePath, expiresInSeconds = 120) {
  await ensurePrivateBuckets();
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(storagePath, expiresInSeconds);
  if (error || !data?.signedUrl) {
    throw error || new Error('Failed to generate signed storage URL.');
  }
  return {
    signedUrl: data.signedUrl,
    expiresIn: expiresInSeconds,
  };
}

module.exports = {
  BUCKETS,
  ensurePrivateBuckets,
  uploadBuffer,
  downloadBuffer,
  createSignedUrl,
};
