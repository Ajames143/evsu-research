jest.mock('../repositories/settingsRepository', () => ({ updateProfile: jest.fn() }));
jest.mock('../middleware/auth', () => ({ revokeSessions: jest.fn() }));
jest.mock('../middleware/upload', () => ({ validateMagicBytes: jest.fn() }));
jest.mock('../middleware/photoUpload', () => ({ PHOTO_DIR: '' }));
jest.mock('../infrastructure/fileStore', () => ({ removeFile: jest.fn() }));

const settings = require('../repositories/settingsRepository');
const service = require('../services/settingsService');
const profile = { first_name: 'Maria', last_name: 'Santos' };

beforeEach(() => {
  jest.clearAllMocks();
  settings.updateProfile.mockResolvedValue({ affectedRows: 1 });
});

it('allows legacy profile submissions without updating the assigned campus', async () => {
  await service.updateProfile(12, { ...profile, campus: 'Other campus' });
  const [, sets] = settings.updateProfile.mock.calls[0];
  expect(sets).not.toContain('campus=?');
});

describe('highest degree profile updates', () => {
  it('saves a trimmed degree on the signed-in user profile', async () => {
    await service.updateProfile(12, { ...profile, highest_degree: '  Master of Science  ' });
    const [userId, sets, values] = settings.updateProfile.mock.calls[0];
    expect(userId).toBe(12);
    expect(values[sets.indexOf('highest_degree=?') - 1]).toBe('Master of Science');
  });

  it.each(['', '   ', null])('clears the degree with %p', async highest_degree => {
    await service.updateProfile(12, { ...profile, highest_degree });
    const [, sets, values] = settings.updateProfile.mock.calls[0];
    expect(values[sets.indexOf('highest_degree=?') - 1]).toBeNull();
  });

  it('preserves an existing degree when older clients omit it', async () => {
    await service.updateProfile(12, profile);
    expect(settings.updateProfile.mock.calls[0][1]).not.toContain('highest_degree=?');
  });

  it('rejects values longer than the database column before writing', async () => {
    await expect(service.updateProfile(12, { ...profile, highest_degree: 'x'.repeat(151) }))
      .rejects.toThrow('Highest degree must be 150 characters or less.');
    expect(settings.updateProfile).not.toHaveBeenCalled();
  });

  it.each([42, {}, [], true].map(value => [value]))('rejects non-text values: %p', async highest_degree => {
    await expect(service.updateProfile(12, { ...profile, highest_degree }))
      .rejects.toThrow('Highest degree must be text.');
    expect(settings.updateProfile).not.toHaveBeenCalled();
  });
});
