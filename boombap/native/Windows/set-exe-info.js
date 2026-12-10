// Setzt Symbol und Versionsinfos der BAP-50.exe ohne wine (resedit, reines JavaScript).
const fs = require('fs');
const R = require('resedit');
const [exePath, icoPath, ver] = process.argv.slice(2);
const exe = R.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
const res = R.NtExecutableResource.from(exe);
const ico = R.Data.IconFile.from(fs.readFileSync(icoPath));
const groups = res.entries.filter((e) => e.type === 14);
if (!groups.length) throw new Error('keine Symbolgruppe gefunden');
for (const g of groups) R.Resource.IconGroupEntry.replaceIconsForResource(res.entries, g.id, g.lang, ico.icons.map((i) => i.data));
const vi = R.Resource.VersionInfo.fromEntries(res.entries)[0];
const [a, b, c] = ver.split('.').map(Number);
for (const lang of vi.getAllLanguagesForStringValues()) {
  vi.setStringValues(lang, {
    ProductName: 'BAP-50', FileDescription: 'BAP-50 Boom-Bap-Sampler', CompanyName: 'Orgoner-DE',
    InternalName: 'BAP-50', OriginalFilename: 'BAP-50.exe', LegalCopyright: 'BAP-50 · Samples CC0',
    ProductVersion: ver, FileVersion: ver,
  });
}
vi.setFileVersion(a, b, c, 0);
vi.setProductVersion(a, b, c, 0);
vi.outputToResourceEntries(res.entries);
res.outputResource(exe);
fs.writeFileSync(exePath, Buffer.from(exe.generate()));
console.log('Symbolgruppen', groups.map((g) => g.id).join(','), '· Version', ver);
