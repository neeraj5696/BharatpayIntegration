import React, { useState, useEffect, useRef } from 'react';
import './SyncDashboard.css';

// SVG Icons
const CalendarIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
);

const UserIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
);

const DatabaseIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"></ellipse><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"></path><path d="M3 12c0 1.66 4 3 9 3s9-1.34 9-3"></path></svg>
);

const SyncIcon = ({ className = "" }) => (
  <svg className={className} xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="23 4 23 10 17 10"></polyline><polyline points="1 20 1 14 7 14"></polyline><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path></svg>
);

const TerminalIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="4 17 10 11 4 5"></polyline><line x1="12" y1="19" x2="20" y2="19"></line></svg>
);

// const CheckIcon = () => (
//   <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
// );

// const AlertIcon = () => (
//   <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
// );

const TrashIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
);

const CopyIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
);

interface LogEntry {
  timestamp: string;
  type: 'info' | 'success' | 'error' | 'request';
  message: string;
}

export default function SyncDashboard() {
  const [activeTab, setActiveTab] = useState<'bulk' | 'employee'>('bulk');
  const [loading, setLoading] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([
    {
      timestamp: new Date().toLocaleTimeString(),
      type: 'info',
      message: 'System Initialized. Cron scheduler checking active databases every 5 minutes.',
    },
  ]);

  // Form states
  const [bulkStart, setBulkStart] = useState('');
  const [bulkEnd, setBulkEnd] = useState('');

  const [empId, setEmpId] = useState('');
  const [empStart, setEmpStart] = useState('');
  const [empEnd, setEmpEnd] = useState('');

  // Dashboard stats
  const [, setTotalSynced] = useState(4829);
  // const [successRate] = useState(99.6);
  const [, setLastSyncTime] = useState<string>('5 minutes ago');
  // Theme: 'dark' | 'light'
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  const consoleEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll the terminal/console to the bottom when logs change
  useEffect(() => {
    if (consoleEndRef.current) {
      consoleEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  // Format today's date to YYYY-MM-DD for the max date constraint
  const getTodayString = () => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const today = getTodayString();

  const addLog = (message: string, type: 'info' | 'success' | 'error' | 'request' = 'info') => {
    setLogs((prev) => [
      ...prev,
      {
        timestamp: new Date().toLocaleTimeString(),
        type,
        message,
      },
    ]);
  };

  const handleClearLogs = () => {
    setLogs([]);
  };

  const handleCopyLogs = () => {
    const logText = logs.map(l => `[${l.timestamp}] [${l.type.toUpperCase()}] ${l.message}`).join('\n');
    navigator.clipboard.writeText(logText);
    addLog('Logs copied to clipboard', 'success');
  };

  // Toggle theme and log the change
  const handleThemeToggle = (checked: boolean) => {
    const newTheme = checked ? 'light' : 'dark';
    setTheme(newTheme);
    addLog(`Theme switched to ${newTheme.toUpperCase()} mode.`, 'info');
  };

  // Helper to read and decode streaming JSON response chunks
  const handleStreamResponse = async (response: Response) => {
    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error("Response body is not readable");
    }

    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || ''; // Keep trailing partial line

      for (const line of lines) {
        if (line.trim()) {
          try {
            const log = JSON.parse(line);
            setLogs((prev) => [
              ...prev,
              {
                timestamp: log.timestamp || new Date().toLocaleTimeString(),
                type: log.type as 'info' | 'success' | 'error' | 'request',
                message: log.message,
              },
            ]);

            // Update stats if final sync results are present
            if (log.data) {
              if (log.data.successCount !== undefined) {
                setTotalSynced((prev) => prev + log.data.successCount);
              }
              setLastSyncTime('Just now');
            }
          } catch (e) {
            console.error('Error parsing stream line:', line, e);
          }
        }
      }
    }
  };

  // Handle Form 1: Range Sync
  const handleBulkSync = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!bulkStart || !bulkEnd) {
      addLog('Error: Start Date and End Date are required.', 'error');
      return;
    }
    if (new Date(bulkStart) > new Date(bulkEnd)) {
      addLog('Error: Start Date cannot be later than End Date.', 'error');
      return;
    }
    if (new Date(bulkEnd) > new Date(today)) {
      addLog('Error: Cannot sync future data.', 'error');
      return;
    }

    // Same month validation check
    const sDate = new Date(bulkStart);
    const eDate = new Date(bulkEnd);
    if (sDate.getFullYear() !== eDate.getFullYear() || sDate.getMonth() !== eDate.getMonth()) {
      addLog('Error: Selected date range must be within the same calendar month.', 'error');
      return;
    }

    setLoading(true);
    addLog(`Manual range sync triggered from ${bulkStart} to ${bulkEnd}`, 'info');

    const payload = { startDate: bulkStart, endDate: bulkEnd };

    try {
      addLog(`[API Request] POST /api/sync/range`, 'request');
      addLog(`Payload: ${JSON.stringify(payload, null, 2)}`, 'info');

      const response = await fetch('/api/sync/range', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorText = await response.text();
        let errorMessage = `HTTP error! Status: ${response.status}`;
        try {
          const errJson = JSON.parse(errorText);
          if (errJson.error) errorMessage = errJson.error;
        } catch { }
        throw new Error(errorMessage);
      }

      await handleStreamResponse(response);
    } catch (err: any) {
      addLog(`Network Request Failed: ${err.message}.`, 'error');
    } finally {
      setLoading(false);
    }
  };

  // Handle Form 2: Employee Sync
  const handleEmployeeSync = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!empId.trim()) {
      addLog('Error: Employee ID is required.', 'error');
      return;
    }
    if (!empStart || !empEnd) {
      addLog('Error: Start Date and End Date are required.', 'error');
      return;
    }
    if (new Date(empStart) > new Date(empEnd)) {
      addLog('Error: Start Date cannot be later than End Date.', 'error');
      return;
    }
    if (new Date(empEnd) > new Date(today)) {
      addLog('Error: Cannot sync future data.', 'error');
      return;
    }

    // Same month validation check
    const sDate = new Date(empStart);
    const eDate = new Date(empEnd);
    if (sDate.getFullYear() !== eDate.getFullYear() || sDate.getMonth() !== eDate.getMonth()) {
      addLog('Error: Selected date range must be within the same calendar month.', 'error');
      return;
    }

    setLoading(true);
    addLog(`Employee sync triggered for ID "${empId}" from ${empStart} to ${empEnd}`, 'info');

    const payload = {
      empid: empId.trim(),
      startDate: empStart,
      endDate: empEnd,
    };

    try {
      addLog(`[API Request] POST /api/sync/employee`, 'request');
      addLog(`Payload: ${JSON.stringify(payload, null, 2)}`, 'info');

      const response = await fetch('/api/sync/employee', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorText = await response.text();
        let errorMessage = `HTTP error! Status: ${response.status}`;
        try {
          const errJson = JSON.parse(errorText);
          if (errJson.error) errorMessage = errJson.error;
        } catch { }
        throw new Error(errorMessage);
      }

      await handleStreamResponse(response);
    } catch (err: any) {
      addLog(`Network Request Failed: ${err.message}.`, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`dashboard-container${theme === 'light' ? ' light-theme' : ''}`}>
      {/* Background Gradient Orbs for Visual Richness */}
      <div className="bg-orb orb-1"></div>
      <div className="bg-orb orb-2"></div>

      <header className="dashboard-header">
        <div className="brand">
          <div className="pulse-indicator"></div>
          <div>
            <h1>Attendance Sync Control</h1>
            <p className="subtitle">Bharatpay Integration Engine — Manual Sync Control Panel</p>
          </div>
        </div>
        <div className="system-status">
          <div className="status-badge">
            <span className="dot online"></span>
            <span>Scheduler Online</span>
          </div>
          <div className="theme-toggle">
            <label className="toggle-label" title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}>
              <span className="toggle-icon">{theme === 'dark' ? '🌙' : '☀️'}</span>
              <input
                type="checkbox"
                checked={theme === 'light'}
                onChange={(e) => handleThemeToggle(e.target.checked)}
              />
              <span className="toggle-slider"></span>
              <span className="toggle-text">{theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</span>
            </label>
          </div>
        </div>
      </header>

      {/* Stats Section
      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon-wrapper blue">
            <DatabaseIcon />
          </div>
          <div className="stat-content">
            <p className="stat-label">Total Records Synced</p>
            <h3 className="stat-value">{totalSynced.toLocaleString()}</h3>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon-wrapper green">
            <CheckIcon />
          </div>
          <div className="stat-content">
            <p className="stat-label">Sync Success Rate</p>
            <h3 className="stat-value">{successRate}%</h3>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon-wrapper purple">
            <SyncIcon className="" />
          </div>
          <div className="stat-content">
            <p className="stat-label">Last Sync Triggered</p>
            <h3 className="stat-value">{lastSyncTime}</h3>
          </div>
        </div>
      </section> */}

      {/* Main Form and Action Section */}
      <div className="dashboard-content-layout">

        {/* Forms Card */}
        <div className="control-card glass">
          <div className="tab-header">
            <button
              className={`tab-btn ${activeTab === 'bulk' ? 'active' : ''}`}
              onClick={() => setActiveTab('bulk')}
            >
              <DatabaseIcon />
              <span>Bulk Range Sync</span>
            </button>
            <button
              className={`tab-btn ${activeTab === 'employee' ? 'active' : ''}`}
              onClick={() => setActiveTab('employee')}
            >
              <UserIcon />
              <span>Specific Employee Sync</span>
            </button>
          </div>

          <div className="tab-body">
            {activeTab === 'bulk' && (
              <form onSubmit={handleBulkSync} className="sync-form animate-fade-in" noValidate>
                <div className="form-info">
                  <h4>Synchronize Entire Range</h4>
                  <p>Fetches and pushes all punches for all employees in the selected period.</p>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label htmlFor="bulkStart">
                      <CalendarIcon />
                      <span>Start Date</span>
                    </label>
                    <input
                      type="date"
                      id="bulkStart"
                      max={today}
                      value={bulkStart}
                      onChange={(e) => setBulkStart(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="bulkEnd">
                      <CalendarIcon />
                      <span>End Date</span>
                    </label>
                    <input
                      type="date"
                      id="bulkEnd"
                      max={today}
                      value={bulkEnd}
                      onChange={(e) => setBulkEnd(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="validation-helper">
                  <span>* Max selectable date is today ({today}).</span>
                </div>

                <button
                  type="submit"
                  className="submit-btn"
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <SyncIcon className="spin" />
                      <span>Syncing Data Range...</span>
                    </>
                  ) : (
                    <>
                      <SyncIcon className="" />
                      <span>Trigger Range Sync</span>
                    </>
                  )}
                </button>
              </form>
            )}

            {activeTab === 'employee' && (
              <form onSubmit={handleEmployeeSync} className="sync-form animate-fade-in" noValidate>
                <div className="form-info">
                  <h4>Targeted Employee Sync</h4>
                  <p>Filter data for one specific user and sync their logs in the timeframe.</p>
                </div>

                <div className="form-group full-width">
                  <label htmlFor="empId">
                    <UserIcon />
                    <span>Employee ID / User ID</span>
                  </label>
                  <input
                    type="text"
                    id="empId"
                    placeholder="e.g. EMP4829, 1024, etc."
                    value={empId}
                    onChange={(e) => setEmpId(e.target.value)}
                    required
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label htmlFor="empStart">
                      <CalendarIcon />
                      <span>Start Date</span>
                    </label>
                    <input
                      type="date"
                      id="empStart"
                      max={today}
                      value={empStart}
                      onChange={(e) => setEmpStart(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="empEnd">
                      <CalendarIcon />
                      <span>End Date</span>
                    </label>
                    <input
                      type="date"
                      id="empEnd"
                      max={today}
                      value={empEnd}
                      onChange={(e) => setEmpEnd(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="validation-helper">
                  <span>* Max selectable date is today ({today}).</span>
                </div>

                <button
                  type="submit"
                  className="submit-btn employee-accent"
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <SyncIcon className="spin" />
                      <span>Syncing Employee...</span>
                    </>
                  ) : (
                    <>
                      <SyncIcon className="" />
                      <span>Sync Employee Data</span>
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Terminal/Console Output Log */}
        <div className="console-card glass">
          <div className="console-header">
            <div className="console-title">
              <TerminalIcon />
              <span>Activity Terminal Log</span>
            </div>
            <div className="console-actions">
              <button
                type="button"
                className="console-btn"
                onClick={handleCopyLogs}
                title="Copy log to clipboard"
                disabled={logs.length === 0}
              >
                <CopyIcon />
                <span>Copy</span>
              </button>
              <button
                type="button"
                className="console-btn"
                onClick={handleClearLogs}
                title="Clear terminal output"
                disabled={logs.length === 0}
              >
                <TrashIcon />
                <span>Clear</span>
              </button>
            </div>
          </div>

          <div className="console-terminal">
            {logs.length === 0 ? (
              <div className="console-empty">
                <TerminalIcon />
                <p>Terminal output is empty. Trigger a manual sync above to inspect activities.</p>
              </div>
            ) : (
              <div className="console-log-list">
                {logs.map((log, index) => (
                  <div key={index} className={`console-line ${log.type}`}>
                    <span className="line-time">[{log.timestamp}]</span>
                    <span className="line-tag">[{log.type.toUpperCase()}]</span>
                    <pre className="line-text">{log.message}</pre>
                  </div>
                ))}
                <div ref={consoleEndRef} />
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
