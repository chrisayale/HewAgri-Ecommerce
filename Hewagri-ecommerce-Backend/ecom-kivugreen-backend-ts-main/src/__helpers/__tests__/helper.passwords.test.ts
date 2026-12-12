import { isValidPin4, hashPWD, comparePWD } from '../helper.passwords';

describe('isValidPin4 (code PIN coopérative)', () => {
  it.each(['1234', '0000', '9999'])('accepte %s (exactement 4 chiffres)', (pin) => {
    expect(isValidPin4(pin)).toBe(true);
  });

  it.each(['123', '12345', 'abcd', '12a4', '', undefined, null, 1234])(
    'rejette %p (pas une chaîne de 4 chiffres)',
    (pin) => {
      expect(isValidPin4(pin)).toBe(false);
    }
  );
});

describe('hashPWD / comparePWD appliqués à un PIN 4 chiffres', () => {
  it('hash puis compare avec succès', async () => {
    const hashed = await hashPWD({ plaintext: '1234' });
    expect(hashed).not.toBe('1234');
    await expect(comparePWD({ plaintext: '1234', hashedtext: hashed })).resolves.toBe(true);
  });

  it('rejette un mauvais pin', async () => {
    const hashed = await hashPWD({ plaintext: '1234' });
    await expect(comparePWD({ plaintext: '4321', hashedtext: hashed })).rejects.toBeDefined();
  });
});
