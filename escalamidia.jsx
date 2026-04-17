import { useState, useEffect, useCallback, useMemo } from "react";

const DEPARTMENTS = ["LIVE", "CORTE", "FOTOGRAFIA", "STORIES"];
const SERVICE_TYPES = [
  { id: "qui", label: "Quinta", short: "QUI", color: "#D4A574", bg: "#2A1F14" },
  { id: "dom_m", label: "Domingo Manhã", short: "DOM M", color: "#7EB8A2", bg: "#142A1F" },
  { id: "dom_n", label: "Domingo Noite", short: "DOM N", color: "#A07EBD", bg: "#1F142A" },
];

const STORAGE_KEY = "igreja-casa-escalas";

const defaultData = {
  volunteers: [
    { id: "v1", name: "Ana Souza", dept: "LIVE", role: "Operador" },
    { id: "v2", name: "Carlos Lima", dept: "LIVE", role: "Diretor" },
    { id: "v3", name: "Beatriz Nunes", dept: "LIVE", role: "Switcher" },
    { id: "v4", name: "Daniel Rocha", dept: "CORTE", role: "Editor" },
    { id: "v5", name: "Fernanda Costa", dept: "CORTE", role: "Editor" },
    { id: "v6", name: "Gabriel Santos", dept: "CORTE", role: "Motion" },
    { id: "v7", name: "Helena Martins", dept: "FOTOGRAFIA", role: "Fotógrafo" },
    { id: "v8", name: "Igor Pereira", dept: "FOTOGRAFIA", role: "Fotógrafo" },
    { id: "v9", name: "Julia Almeida", dept: "FOTOGRAFIA", role: "Tratamento" },
    { id: "v10", name: "Lucas Ferreira", dept: "STORIES", role: "Videomaker" },
    { id: "v11", name: "Marina Oliveira", dept: "STORIES", role: "Videomaker" },
    { id: "v12", name: "Pedro Barbosa", dept: "STORIES", role: "Designer" },
  ],
  schedules: {},
  checkins: {},
};

function generateDates() {
  const dates = [];
  const start = new Date(2026, 3, 16);
  const end = new Date(2026, 6, 12);
  let d = new Date(start);
  while (d <= end) {
    const day = d.getDay();
    if (day === 4) dates.push({ date: fmt(d), type: "qui" });
    if (day === 0) {
      dates.push({ date: fmt(d), type: "dom_m" });
      dates.push({ date: fmt(d), type: "dom_n" });
    }
    d.setDate(d.getDate() + 1);
  }
  return dates;
}

function fmt(d) {
  return `${String(d.getDate()).padStart(2,"0")}/${String(d.getMonth()+1).padStart(2,"0")}`;
}

function weekday(dateStr) {
  const [dd, mm] = dateStr.split("/").map(Number);
  const d = new Date(2026, mm - 1, dd);
  return ["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"][d.getDay()];
}

const allDates = generateDates();

function getUpcoming(n = 6) {
  const today = new Date();
  const todayStr = fmt(today);
  const idx = allDates.findIndex(d => d.date >= todayStr);
  return allDates.slice(Math.max(0, idx), Math.max(0, idx) + n);
}

export default function App() {
  const [data, setData] = useState(defaultData);
  const [page, setPage] = useState("dashboard");
  const [selectedDept, setSelectedDept] = useState("LIVE");
  const [selectedService, setSelectedService] = useState(null);
  const [showVolForm, setShowVolForm] = useState(false);
  const [newVol, setNewVol] = useState({ name: "", dept: "LIVE", role: "" });
  const [toast, setToast] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const r = await window.storage.get(STORAGE_KEY);
        if (r?.value) setData(JSON.parse(r.value));
      } catch {}
    })();
  }, []);

  const save = useCallback(async (d) => {
    setData(d);
    try { await window.storage.set(STORAGE_KEY, JSON.stringify(d)); } catch {}
  }, []);

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const scheduleKey = (date, type) => `${date}_${type}`;

  const toggleSchedule = (volId, date, type) => {
    const key = scheduleKey(date, type);
    const cur = data.schedules[key] || [];
    const next = cur.includes(volId) ? cur.filter(v => v !== volId) : [...cur, volId];
    save({ ...data, schedules: { ...data.schedules, [key]: next } });
  };

  const toggleCheckin = (volId, date, type) => {
    const key = scheduleKey(date, type);
    const cur = data.checkins[key] || [];
    const next = cur.includes(volId) ? cur.filter(v => v !== volId) : [...cur, volId];
    save({ ...data, checkins: { ...data.checkins, [key]: next } });
    if (!cur.includes(volId)) notify(`✓ Check-in confirmado`);
  };

  const addVolunteer = () => {
    if (!newVol.name.trim() || !newVol.role.trim()) return;
    const id = "v" + Date.now();
    save({ ...data, volunteers: [...data.volunteers, { id, ...newVol }] });
    setNewVol({ name: "", dept: selectedDept, role: "" });
    setShowVolForm(false);
    notify("Voluntário adicionado");
  };

  const removeVolunteer = (id) => {
    save({
      ...data,
      volunteers: data.volunteers.filter(v => v.id !== id),
      schedules: Object.fromEntries(Object.entries(data.schedules).map(([k, v]) => [k, v.filter(x => x !== id)])),
      checkins: Object.fromEntries(Object.entries(data.checkins).map(([k, v]) => [k, v.filter(x => x !== id)])),
    });
    notify("Voluntário removido");
  };

  const getVolAttendance = (volId) => {
    let scheduled = 0, present = 0;
    for (const [key, vols] of Object.entries(data.schedules)) {
      if (vols.includes(volId)) {
        scheduled++;
        if ((data.checkins[key] || []).includes(volId)) present++;
      }
    }
    return { scheduled, present, pct: scheduled > 0 ? Math.round((present / scheduled) * 100) : null };
  };

  const deptVols = useMemo(() => data.volunteers.filter(v => v.dept === selectedDept), [data.volunteers, selectedDept]);
  const upcoming = useMemo(() => getUpcoming(6), []);

  const svcInfo = (type) => SERVICE_TYPES.find(s => s.id === type);

  // Stats
  const totalVols = data.volunteers.length;
  const deptCounts = DEPARTMENTS.map(d => ({ dept: d, count: data.volunteers.filter(v => v.dept === d).length }));

  return (
    <div style={{ minHeight: "100vh", background: "#0C0C0E", color: "#E8E4DF", fontFamily: "'Outfit', sans-serif" }}>
      <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&family=Playfair+Display:ital,wght@0,700;1,400&display=swap" rel="stylesheet" />

      {toast && (
        <div style={{ position: "fixed", top: 20, right: 20, zIndex: 999, background: "#1A1A1E", border: "1px solid #D4A574", borderRadius: 12, padding: "12px 20px", color: "#D4A574", fontWeight: 600, fontSize: 14, boxShadow: "0 8px 32px rgba(212,165,116,0.15)", animation: "fadeIn .3s" }}>
          {toast}
        </div>
      )}

      {/* NAV */}
      <nav style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 24px", borderBottom: "1px solid #1E1E22", background: "#0C0C0E", position: "sticky", top: 0, zIndex: 50 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 36, height: 36, borderRadius: "50%", background: "linear-gradient(135deg, #D4A574, #A07EBD)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 16, color: "#0C0C0E" }}>IC</div>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: 1 }}>IGREJA CASA</div>
            <div style={{ fontSize: 10, color: "#666", letterSpacing: 2, textTransform: "uppercase" }}>Mídia • Escalas</div>
          </div>
        </div>
      </nav>

      {/* TABS */}
      <div style={{ display: "flex", gap: 2, padding: "0 16px", background: "#0C0C0E", borderBottom: "1px solid #1E1E22", overflowX: "auto" }}>
        {[
          { id: "dashboard", icon: "◉", label: "Início" },
          { id: "schedule", icon: "▦", label: "Escalas" },
          { id: "checkin", icon: "✓", label: "Check-in" },
          { id: "history", icon: "◷", label: "Histórico" },
          { id: "team", icon: "◎", label: "Time" },
        ].map(tab => (
          <button key={tab.id} onClick={() => setPage(tab.id)} style={{
            padding: "14px 18px", border: "none", background: "none", color: page === tab.id ? "#D4A574" : "#555",
            borderBottom: page === tab.id ? "2px solid #D4A574" : "2px solid transparent",
            fontFamily: "inherit", fontSize: 13, fontWeight: page === tab.id ? 700 : 500, cursor: "pointer",
            transition: "all .2s", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 6
          }}>
            <span style={{ fontSize: 15 }}>{tab.icon}</span> {tab.label}
          </button>
        ))}
      </div>

      <div style={{ padding: "20px 16px", maxWidth: 900, margin: "0 auto" }}>

        {/* DASHBOARD */}
        {page === "dashboard" && (
          <div>
            <div style={{ marginBottom: 28 }}>
              <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: 28, fontWeight: 700, margin: 0, lineHeight: 1.2 }}>
                Painel de<br /><span style={{ color: "#D4A574" }}>Escalas</span>
              </h1>
              <p style={{ color: "#666", fontSize: 13, marginTop: 6 }}>Departamento de Mídia • Igreja Casa</p>
            </div>

            {/* Stats */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10, marginBottom: 24 }}>
              <div style={{ background: "#141416", borderRadius: 14, padding: "18px 16px", border: "1px solid #1E1E22" }}>
                <div style={{ fontSize: 11, color: "#666", textTransform: "uppercase", letterSpacing: 1, marginBottom: 4 }}>Voluntários</div>
                <div style={{ fontSize: 32, fontWeight: 800, color: "#D4A574" }}>{totalVols}</div>
              </div>
              <div style={{ background: "#141416", borderRadius: 14, padding: "18px 16px", border: "1px solid #1E1E22" }}>
                <div style={{ fontSize: 11, color: "#666", textTransform: "uppercase", letterSpacing: 1, marginBottom: 4 }}>Departamentos</div>
                <div style={{ fontSize: 32, fontWeight: 800, color: "#7EB8A2" }}>{DEPARTMENTS.length}</div>
              </div>
            </div>

            {/* Dept breakdown */}
            <div style={{ background: "#141416", borderRadius: 14, padding: 18, border: "1px solid #1E1E22", marginBottom: 24 }}>
              <div style={{ fontSize: 12, color: "#666", textTransform: "uppercase", letterSpacing: 1, marginBottom: 14 }}>Por departamento</div>
              {deptCounts.map(d => (
                <div key={d.dept} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 0", borderBottom: "1px solid #1E1E22" }}>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{d.dept}</span>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div style={{ width: 80, height: 4, background: "#1E1E22", borderRadius: 2 }}>
                      <div style={{ width: `${(d.count / Math.max(totalVols, 1)) * 100}%`, height: 4, background: "#D4A574", borderRadius: 2 }} />
                    </div>
                    <span style={{ fontSize: 14, fontWeight: 700, color: "#D4A574", minWidth: 20, textAlign: "right" }}>{d.count}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Upcoming */}
            <div style={{ background: "#141416", borderRadius: 14, padding: 18, border: "1px solid #1E1E22" }}>
              <div style={{ fontSize: 12, color: "#666", textTransform: "uppercase", letterSpacing: 1, marginBottom: 14 }}>Próximos cultos</div>
              {upcoming.map((s, i) => {
                const info = svcInfo(s.type);
                const key = scheduleKey(s.date, s.type);
                const count = (data.schedules[key] || []).length;
                return (
                  <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 0", borderBottom: i < upcoming.length - 1 ? "1px solid #1E1E22" : "none" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <div style={{ width: 8, height: 8, borderRadius: "50%", background: info.color }} />
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{s.date} — {info.label}</div>
                        <div style={{ fontSize: 11, color: "#555" }}>{weekday(s.date)}</div>
                      </div>
                    </div>
                    <div style={{ fontSize: 12, color: count > 0 ? info.color : "#444", fontWeight: 600 }}>
                      {count > 0 ? `${count} escalados` : "Sem escala"}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* SCHEDULE */}
        {page === "schedule" && (
          <div>
            <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 24, margin: "0 0 6px" }}>
              Montar <span style={{ color: "#D4A574" }}>Escalas</span>
            </h2>
            <p style={{ color: "#555", fontSize: 13, marginBottom: 20 }}>Selecione o culto, depois marque os voluntários escalados.</p>

            {/* Dept tabs */}
            <div style={{ display: "flex", gap: 6, marginBottom: 16, flexWrap: "wrap" }}>
              {DEPARTMENTS.map(d => (
                <button key={d} onClick={() => setSelectedDept(d)} style={{
                  padding: "8px 16px", borderRadius: 20, border: selectedDept === d ? "none" : "1px solid #2A2A2E",
                  background: selectedDept === d ? "#D4A574" : "transparent", color: selectedDept === d ? "#0C0C0E" : "#888",
                  fontFamily: "inherit", fontSize: 12, fontWeight: 700, cursor: "pointer", transition: "all .2s"
                }}>{d}</button>
              ))}
            </div>

            {/* Service selector */}
            <div style={{ display: "flex", gap: 8, marginBottom: 20, overflowX: "auto", paddingBottom: 4 }}>
              {upcoming.map((s, i) => {
                const info = svcInfo(s.type);
                const isActive = selectedService && selectedService.date === s.date && selectedService.type === s.type;
                return (
                  <button key={i} onClick={() => setSelectedService(s)} style={{
                    padding: "12px 14px", borderRadius: 12, border: isActive ? `2px solid ${info.color}` : "1px solid #1E1E22",
                    background: isActive ? info.bg : "#141416", color: isActive ? info.color : "#666",
                    fontFamily: "inherit", fontSize: 12, fontWeight: 600, cursor: "pointer", minWidth: 90, textAlign: "center",
                    transition: "all .2s"
                  }}>
                    <div style={{ fontSize: 16, fontWeight: 800 }}>{s.date}</div>
                    <div style={{ fontSize: 10, marginTop: 2, textTransform: "uppercase", letterSpacing: 1 }}>{info.short}</div>
                  </button>
                );
              })}
            </div>

            {selectedService ? (
              <div>
                {(() => {
                  const info = svcInfo(selectedService.type);
                  const key = scheduleKey(selectedService.date, selectedService.type);
                  const scheduled = data.schedules[key] || [];
                  return (
                    <div style={{ background: "#141416", borderRadius: 14, border: "1px solid #1E1E22", overflow: "hidden" }}>
                      <div style={{ padding: "14px 18px", background: info.bg, borderBottom: `1px solid ${info.color}22`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <div>
                          <span style={{ color: info.color, fontWeight: 700, fontSize: 14 }}>{selectedService.date} — {info.label}</span>
                          <span style={{ color: "#555", fontSize: 12, marginLeft: 10 }}>{selectedDept}</span>
                        </div>
                        <span style={{ background: info.color + "22", color: info.color, padding: "4px 10px", borderRadius: 12, fontSize: 11, fontWeight: 700 }}>
                          {scheduled.filter(id => deptVols.some(v => v.id === id)).length} escalados
                        </span>
                      </div>
                      {deptVols.length === 0 ? (
                        <div style={{ padding: 30, textAlign: "center", color: "#444", fontSize: 13 }}>Nenhum voluntário neste departamento</div>
                      ) : (
                        deptVols.map(vol => {
                          const isScheduled = scheduled.includes(vol.id);
                          return (
                            <div key={vol.id} onClick={() => toggleSchedule(vol.id, selectedService.date, selectedService.type)} style={{
                              display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 18px",
                              borderBottom: "1px solid #1E1E22", cursor: "pointer", transition: "background .15s",
                              background: isScheduled ? info.bg : "transparent"
                            }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                                <div style={{
                                  width: 34, height: 34, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center",
                                  background: isScheduled ? info.color : "#1E1E22", color: isScheduled ? "#0C0C0E" : "#555",
                                  fontWeight: 700, fontSize: 13, transition: "all .2s"
                                }}>{vol.name.charAt(0)}</div>
                                <div>
                                  <div style={{ fontSize: 14, fontWeight: 600, color: isScheduled ? "#E8E4DF" : "#888" }}>{vol.name}</div>
                                  <div style={{ fontSize: 11, color: "#555" }}>{vol.role}</div>
                                </div>
                              </div>
                              <div style={{
                                width: 22, height: 22, borderRadius: 6, border: isScheduled ? `2px solid ${info.color}` : "2px solid #333",
                                background: isScheduled ? info.color : "transparent", display: "flex", alignItems: "center", justifyContent: "center",
                                transition: "all .2s"
                              }}>
                                {isScheduled && <span style={{ color: "#0C0C0E", fontSize: 14, fontWeight: 800 }}>✓</span>}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  );
                })()}
              </div>
            ) : (
              <div style={{ padding: 40, textAlign: "center", color: "#444", fontSize: 13, background: "#141416", borderRadius: 14, border: "1px solid #1E1E22" }}>
                Selecione um culto acima para montar a escala
              </div>
            )}
          </div>
        )}

        {/* CHECK-IN */}
        {page === "checkin" && (
          <div>
            <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 24, margin: "0 0 6px" }}>
              <span style={{ color: "#7EB8A2" }}>Check-in</span> de Presença
            </h2>
            <p style={{ color: "#555", fontSize: 13, marginBottom: 20 }}>Confirme quem está presente no culto.</p>

            {/* Service selector */}
            <div style={{ display: "flex", gap: 8, marginBottom: 16, overflowX: "auto", paddingBottom: 4 }}>
              {upcoming.slice(0, 3).map((s, i) => {
                const info = svcInfo(s.type);
                const isActive = selectedService && selectedService.date === s.date && selectedService.type === s.type;
                return (
                  <button key={i} onClick={() => setSelectedService(s)} style={{
                    padding: "14px 18px", borderRadius: 12, border: isActive ? `2px solid ${info.color}` : "1px solid #1E1E22",
                    background: isActive ? info.bg : "#141416", color: isActive ? info.color : "#666",
                    fontFamily: "inherit", fontSize: 13, fontWeight: 600, cursor: "pointer", flex: 1, textAlign: "center"
                  }}>
                    <div style={{ fontSize: 18, fontWeight: 800 }}>{s.date}</div>
                    <div style={{ fontSize: 10, marginTop: 2, letterSpacing: 1 }}>{info.short}</div>
                  </button>
                );
              })}
            </div>

            {/* Dept filter */}
            <div style={{ display: "flex", gap: 6, marginBottom: 18, flexWrap: "wrap" }}>
              {["TODOS", ...DEPARTMENTS].map(d => (
                <button key={d} onClick={() => setSelectedDept(d === "TODOS" ? "TODOS" : d)} style={{
                  padding: "6px 14px", borderRadius: 16, border: (d === "TODOS" ? selectedDept === "TODOS" : selectedDept === d) ? "none" : "1px solid #2A2A2E",
                  background: (d === "TODOS" ? selectedDept === "TODOS" : selectedDept === d) ? "#7EB8A2" : "transparent",
                  color: (d === "TODOS" ? selectedDept === "TODOS" : selectedDept === d) ? "#0C0C0E" : "#666",
                  fontFamily: "inherit", fontSize: 11, fontWeight: 700, cursor: "pointer"
                }}>{d}</button>
              ))}
            </div>

            {selectedService ? (() => {
              const info = svcInfo(selectedService.type);
              const key = scheduleKey(selectedService.date, selectedService.type);
              const scheduled = data.schedules[key] || [];
              const checkedIn = data.checkins[key] || [];
              const vols = data.volunteers.filter(v => scheduled.includes(v.id) && (selectedDept === "TODOS" || v.dept === selectedDept));

              return vols.length === 0 ? (
                <div style={{ padding: 40, textAlign: "center", color: "#444", fontSize: 13, background: "#141416", borderRadius: 14, border: "1px solid #1E1E22" }}>
                  Nenhum voluntário escalado para este culto{selectedDept !== "TODOS" ? ` em ${selectedDept}` : ""}
                </div>
              ) : (
                <div style={{ background: "#141416", borderRadius: 14, border: "1px solid #1E1E22", overflow: "hidden" }}>
                  <div style={{ padding: "12px 18px", background: "#0C0C0E", borderBottom: "1px solid #1E1E22", display: "flex", justifyContent: "space-between" }}>
                    <span style={{ fontSize: 12, color: "#666" }}>{vols.length} escalados</span>
                    <span style={{ fontSize: 12, color: "#7EB8A2", fontWeight: 700 }}>{vols.filter(v => checkedIn.includes(v.id)).length} presentes</span>
                  </div>
                  {vols.map(vol => {
                    const isPresent = checkedIn.includes(vol.id);
                    return (
                      <div key={vol.id} onClick={() => toggleCheckin(vol.id, selectedService.date, selectedService.type)} style={{
                        display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 18px",
                        borderBottom: "1px solid #1E1E22", cursor: "pointer",
                        background: isPresent ? "#0D1F16" : "transparent", transition: "all .2s"
                      }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                          <div style={{
                            width: 38, height: 38, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center",
                            background: isPresent ? "#7EB8A2" : "#1E1E22", color: isPresent ? "#0C0C0E" : "#555",
                            fontWeight: 700, fontSize: 14, transition: "all .25s"
                          }}>{isPresent ? "✓" : vol.name.charAt(0)}</div>
                          <div>
                            <div style={{ fontSize: 14, fontWeight: 600, color: isPresent ? "#E8E4DF" : "#888" }}>{vol.name}</div>
                            <div style={{ fontSize: 11, color: "#555" }}>{vol.dept} • {vol.role}</div>
                          </div>
                        </div>
                        <div style={{
                          padding: "6px 14px", borderRadius: 20, fontSize: 11, fontWeight: 700,
                          background: isPresent ? "#7EB8A222" : "#1E1E22", color: isPresent ? "#7EB8A2" : "#444"
                        }}>{isPresent ? "PRESENTE" : "AUSENTE"}</div>
                      </div>
                    );
                  })}
                </div>
              );
            })() : (
              <div style={{ padding: 40, textAlign: "center", color: "#444", fontSize: 13, background: "#141416", borderRadius: 14, border: "1px solid #1E1E22" }}>
                Selecione um culto acima para fazer o check-in
              </div>
            )}
          </div>
        )}

        {/* HISTORY */}
        {page === "history" && (
          <div>
            <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 24, margin: "0 0 6px" }}>
              <span style={{ color: "#A07EBD" }}>Histórico</span> de Presença
            </h2>
            <p style={{ color: "#555", fontSize: 13, marginBottom: 20 }}>Acompanhe a frequência de cada voluntário.</p>

            <div style={{ display: "flex", gap: 6, marginBottom: 18, flexWrap: "wrap" }}>
              {DEPARTMENTS.map(d => (
                <button key={d} onClick={() => setSelectedDept(d)} style={{
                  padding: "8px 16px", borderRadius: 20, border: selectedDept === d ? "none" : "1px solid #2A2A2E",
                  background: selectedDept === d ? "#A07EBD" : "transparent", color: selectedDept === d ? "#0C0C0E" : "#888",
                  fontFamily: "inherit", fontSize: 12, fontWeight: 700, cursor: "pointer"
                }}>{d}</button>
              ))}
            </div>

            <div style={{ background: "#141416", borderRadius: 14, border: "1px solid #1E1E22", overflow: "hidden" }}>
              {deptVols.map((vol, i) => {
                const att = getVolAttendance(vol.id);
                const pctColor = att.pct === null ? "#444" : att.pct >= 75 ? "#7EB8A2" : att.pct >= 50 ? "#D4A574" : "#E74C3C";
                return (
                  <div key={vol.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 18px", borderBottom: i < deptVols.length - 1 ? "1px solid #1E1E22" : "none" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <div style={{ width: 38, height: 38, borderRadius: "50%", background: "#1E1E22", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 14, color: "#888" }}>{vol.name.charAt(0)}</div>
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 600 }}>{vol.name}</div>
                        <div style={{ fontSize: 11, color: "#555" }}>{vol.role} • {att.present}/{att.scheduled} cultos</div>
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: 22, fontWeight: 800, color: pctColor }}>{att.pct !== null ? `${att.pct}%` : "—"}</div>
                      {att.pct !== null && (
                        <div style={{ width: 60, height: 4, background: "#1E1E22", borderRadius: 2, marginTop: 4 }}>
                          <div style={{ width: `${att.pct}%`, height: 4, background: pctColor, borderRadius: 2, transition: "width .3s" }} />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              {deptVols.length === 0 && (
                <div style={{ padding: 30, textAlign: "center", color: "#444", fontSize: 13 }}>Nenhum voluntário neste departamento</div>
              )}
            </div>
          </div>
        )}

        {/* TEAM */}
        {page === "team" && (
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 }}>
              <div>
                <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 24, margin: "0 0 6px" }}>
                  Meu <span style={{ color: "#D4A574" }}>Time</span>
                </h2>
                <p style={{ color: "#555", fontSize: 13, margin: 0 }}>Gerencie os voluntários do departamento.</p>
              </div>
              <button onClick={() => { setShowVolForm(!showVolForm); setNewVol({ name: "", dept: selectedDept, role: "" }); }} style={{
                padding: "10px 18px", borderRadius: 12, border: "none", background: "#D4A574", color: "#0C0C0E",
                fontFamily: "inherit", fontSize: 13, fontWeight: 700, cursor: "pointer"
              }}>{showVolForm ? "✕ Fechar" : "+ Adicionar"}</button>
            </div>

            {showVolForm && (
              <div style={{ background: "#141416", borderRadius: 14, padding: 18, border: "1px solid #D4A57444", marginBottom: 18 }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <input value={newVol.name} onChange={e => setNewVol({ ...newVol, name: e.target.value })} placeholder="Nome do voluntário" style={{
                    padding: "12px 14px", borderRadius: 10, border: "1px solid #2A2A2E", background: "#0C0C0E", color: "#E8E4DF",
                    fontFamily: "inherit", fontSize: 14, outline: "none"
                  }} />
                  <div style={{ display: "flex", gap: 8 }}>
                    <select value={newVol.dept} onChange={e => setNewVol({ ...newVol, dept: e.target.value })} style={{
                      padding: "12px 14px", borderRadius: 10, border: "1px solid #2A2A2E", background: "#0C0C0E", color: "#E8E4DF",
                      fontFamily: "inherit", fontSize: 14, outline: "none", flex: 1
                    }}>
                      {DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}
                    </select>
                    <input value={newVol.role} onChange={e => setNewVol({ ...newVol, role: e.target.value })} placeholder="Função" style={{
                      padding: "12px 14px", borderRadius: 10, border: "1px solid #2A2A2E", background: "#0C0C0E", color: "#E8E4DF",
                      fontFamily: "inherit", fontSize: 14, outline: "none", flex: 1
                    }} />
                  </div>
                  <button onClick={addVolunteer} style={{
                    padding: "12px", borderRadius: 10, border: "none", background: "#D4A574", color: "#0C0C0E",
                    fontFamily: "inherit", fontSize: 14, fontWeight: 700, cursor: "pointer"
                  }}>Salvar voluntário</button>
                </div>
              </div>
            )}

            <div style={{ display: "flex", gap: 6, marginBottom: 18, flexWrap: "wrap" }}>
              {DEPARTMENTS.map(d => (
                <button key={d} onClick={() => setSelectedDept(d)} style={{
                  padding: "8px 16px", borderRadius: 20, border: selectedDept === d ? "none" : "1px solid #2A2A2E",
                  background: selectedDept === d ? "#D4A574" : "transparent", color: selectedDept === d ? "#0C0C0E" : "#888",
                  fontFamily: "inherit", fontSize: 12, fontWeight: 700, cursor: "pointer"
                }}>{d}</button>
              ))}
            </div>

            <div style={{ background: "#141416", borderRadius: 14, border: "1px solid #1E1E22", overflow: "hidden" }}>
              {deptVols.map((vol, i) => (
                <div key={vol.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 18px", borderBottom: i < deptVols.length - 1 ? "1px solid #1E1E22" : "none" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <div style={{ width: 38, height: 38, borderRadius: "50%", background: "linear-gradient(135deg, #D4A574, #A07EBD)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 14, color: "#0C0C0E" }}>{vol.name.charAt(0)}</div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{vol.name}</div>
                      <div style={{ fontSize: 11, color: "#555" }}>{vol.role}</div>
                    </div>
                  </div>
                  <button onClick={() => removeVolunteer(vol.id)} style={{ background: "none", border: "1px solid #333", borderRadius: 8, padding: "6px 12px", color: "#555", fontFamily: "inherit", fontSize: 11, cursor: "pointer" }}>Remover</button>
                </div>
              ))}
              {deptVols.length === 0 && (
                <div style={{ padding: 30, textAlign: "center", color: "#444", fontSize: 13 }}>Nenhum voluntário neste departamento</div>
              )}
            </div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes fadeIn { from { opacity: 0; transform: translateY(-8px); } to { opacity: 1; transform: translateY(0); } }
        * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
        ::-webkit-scrollbar { height: 4px; width: 4px; }
        ::-webkit-scrollbar-track { background: #0C0C0E; }
        ::-webkit-scrollbar-thumb { background: #2A2A2E; border-radius: 4px; }
        button:hover { opacity: 0.9; }
        input::placeholder { color: #444; }
      `}</style>
    </div>
  );
}
