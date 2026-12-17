import { BRAND_PRESETS, monogram, type ClubProfile } from "./clubProfile";

export function SettingsScreen({
  club,
  history,
  importNote,
  importError,
  onClubName,
  onColors,
  onResetBranding,
  onLogo,
  onRemoveLogo,
  onImportFile,
}: {
  club: ClubProfile;
  history: { id: string; label: string; importedAt: string; playerCount: number; matchCount: number }[];
  importNote: string | null;
  importError: string | null;
  onClubName: (name: string) => void;
  onColors: (primary: string, secondary: string) => void;
  onResetBranding: () => void;
  onLogo: (file: File) => void;
  onRemoveLogo: () => void;
  onImportFile: (file: File) => void;
}) {
  return (
    <div className="settings-screen">
      <section className="settings-card club-preview" aria-label="Live club identity">
        <p className="settings-kicker">Impact Stats</p>
        <div className="club-preview-row">
          <ClubBadge club={club} size={64} />
          <div>
            <h2>{club.clubName.trim() || "Home Club"}</h2>
            <p>Live club identity</p>
          </div>
        </div>
        <div className="swatch-row">
          <span className="swatch" style={{ background: club.primaryColor }} />
          <span>{club.primaryColor}</span>
          <span className="swatch" style={{ background: club.secondaryColor }} />
          <span>{club.secondaryColor}</span>
        </div>
      </section>

      <section className="settings-card">
        <h2>Club name</h2>
        <label className="field">
          <span>Name shown with Impact Stats</span>
          <input
            value={club.clubName}
            aria-label="Club name"
            onChange={(event) => onClubName(event.target.value)}
          />
        </label>
      </section>

      <section className="settings-card">
        <h2>Brand colors</h2>
        <div className="color-row">
          <label>
            Primary
            <input
              type="color"
              aria-label="Primary color"
              value={club.primaryColor}
              onChange={(event) => onColors(event.target.value, club.secondaryColor)}
            />
          </label>
          <label>
            Secondary
            <input
              type="color"
              aria-label="Secondary color"
              value={club.secondaryColor}
              onChange={(event) => onColors(club.primaryColor, event.target.value)}
            />
          </label>
        </div>
        <div className="preset-row">
          {BRAND_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              className="preset"
              onClick={() => onColors(preset.primary, preset.secondary)}
            >
              <span className="swatch" style={{ background: preset.primary }} />
              <span className="swatch" style={{ background: preset.secondary }} />
              {preset.name}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-quiet" onClick={onResetBranding}>
          Reset Branding
        </button>
      </section>

      <section className="settings-card">
        <h2>Club logo</h2>
        <ClubBadge club={club} size={72} />
        <label className="btn btn-primary file-label">
          Upload logo
          <input
            type="file"
            accept="image/*"
            aria-label="Club logo"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) onLogo(file);
            }}
          />
        </label>
        <button type="button" className="btn btn-quiet" onClick={onRemoveLogo} disabled={!club.logoDataUrl}>
          Remove Logo
        </button>
      </section>

      <section className="settings-card">
        <h2>Import match stats</h2>
        <p>
          Choose a JSON archive or a CSV box score. The app’s own export works, and so does a generic sheet with player, jersey, and count columns.
        </p>
        <label className="btn btn-primary file-label">
          Choose file
          <input
            type="file"
            accept=".csv,text/csv,.json,application/json"
            aria-label="Import match stats"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) onImportFile(file);
            }}
          />
        </label>
        {importError ? <p className="settings-error">{importError}</p> : null}
        {importNote ? <p className="settings-ok">{importNote}</p> : null}
        {history.length > 0 ? (
          <ul className="history-list">
            {history.slice().reverse().map((item) => (
              <li key={item.id}>
                {item.label} · {item.matchCount} {item.matchCount === 1 ? "match" : "matches"} · {item.playerCount} players
              </li>
            ))}
          </ul>
        ) : (
          <p>No matches in history yet.</p>
        )}
      </section>

      <section className="settings-card">
        <h2>Local storage and future cloud sync</h2>
        <p>
          Stats, the roster, the club profile, and the #@$!& tally are saved in this browser only. They stay on this device after a reload, and they are not sent to a server.
        </p>
        <p className="sync-note">
          Cloud sync is planned for a future web update. The iOS app can already sync with iCloud. This web app does not sync yet.
        </p>
      </section>
    </div>
  );
}

export function ClubBadge({ club, size }: { club: ClubProfile; size: number }) {
  const style = {
    width: size,
    height: size,
    background: club.secondaryColor,
    color: "#fff",
    border: `3px solid ${club.primaryColor}`,
  };
  if (club.logoDataUrl) {
    return <img className="club-badge" style={style} src={club.logoDataUrl} alt="" />;
  }
  return (
    <span className="club-badge" style={style} aria-hidden="true">
      {monogram(club.clubName)}
    </span>
  );
}
