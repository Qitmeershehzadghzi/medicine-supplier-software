const limits = { name: 120, address: 300, phone: 50, license: 100 };

export function validateBusinessProfile(input = {}) {
  const profile = {};
  const invalid = message => Object.assign(new Error(message), { statusCode: 400 });
  for (const [field, limit] of Object.entries(limits)) {
    const value = typeof input[field] === 'string' ? input[field].trim() : '';
    if (!value || value.length > limit) throw invalid(`Enter a valid business ${field}.`);
    profile[field] = value;
  }

  const logo = input.logo || '';
  if (logo) {
    const match = typeof logo === 'string' && /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(logo);
    if (!match || logo.length > 410_000) throw invalid('Upload a PNG, JPEG or WebP logo under 300 KB.');
    const bytes = Buffer.from(match[2], 'base64');
    const signatures = {
      png: bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')),
      jpeg: bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex')),
      webp: bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP'
    };
    if (!signatures[match[1]]) throw invalid('The logo contents do not match its file type.');
  }
  return { ...profile, logo };
}
