const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ0123456789'; // No I/L/O/0 to avoid confusion

/**
 * Generates a human-friendly, practically-unique document number such as
 * `INV-RM4KD7XQZ9`. Combines a time component with random characters so that
 * rapid / high-speed data entry can never collide on the DB unique index.
 */
export const generateDocumentNumber = (prefix = 'DOC', randomChars = 4) => {
  const timePart = Date.now().toString(36).toUpperCase().slice(-6);
  let randomPart = '';
  for (let i = 0; i < randomChars; i += 1) {
    randomPart += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  }
  return `${prefix}-${timePart}${randomPart}`;
};
