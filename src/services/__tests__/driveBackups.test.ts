import { backupDescription, backupOwner, chooseBackupTarget, DriveBackupFile, listBackupFiles } from '../driveBackups';

const MAIN = 'pao-duro-backup-latest.json';
const file = (id: string, name: string, modifiedTime = '2026-12-01T10:00:00Z', description?: string): DriveBackupFile => ({
  id, name, modifiedTime, description,
});

describe('onde o backup é gravado', () => {
  it('atualiza o arquivo que já é deste aparelho, com qualquer nome', () => {
    const files = [file('a', MAIN), file('b', 'pao-duro-backup-latest-bia.json')];
    expect(chooseBackupTarget({ files, knownFileId: 'b', profileName: 'Bia' })).toEqual({ fileId: 'b' });
  });

  it('primeiro backup da conta usa o nome de sempre', () => {
    expect(chooseBackupTarget({ files: [], knownFileId: 'apagado', profileName: 'Ana' })).toEqual({ name: MAIN });
  });

  it('nunca sobrescreve o backup de outro celular na mesma conta', () => {
    const files = [file('a', MAIN)];
    expect(chooseBackupTarget({ files, knownFileId: null, profileName: 'Béa Souza' })).toEqual({
      name: 'pao-duro-backup-latest-bea-souza.json',
    });
    files.push(file('b', 'pao-duro-backup-latest-bea-souza.json'));
    expect(chooseBackupTarget({ files, knownFileId: null, profileName: 'Béa Souza' })).toEqual({
      name: 'pao-duro-backup-latest-bea-souza-2.json',
    });
    expect(chooseBackupTarget({ files, knownFileId: null, profileName: ' ' })).toEqual({
      name: 'pao-duro-backup-latest-aparelho.json',
    });
  });
});

it('na restauração, o arquivo cifrado do casal não é backup e o mais recente vem primeiro', () => {
  const files = [
    file('a', MAIN, '2026-12-01T10:00:00Z'),
    file('enc', 'couple_sync_userA.enc', '2026-12-20T10:00:00Z'),
    file('b', 'pao-duro-backup-latest-bia.json', '2026-12-10T10:00:00Z', backupDescription('Bia')),
  ];
  expect(listBackupFiles(files).map((f) => f.id)).toEqual(['b', 'a']);
  expect(listBackupFiles(files).map(backupOwner)).toEqual(['Bia', null]);
});
