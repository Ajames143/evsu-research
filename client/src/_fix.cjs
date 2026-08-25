const fs = require('fs');

{
  const p = 'pages/CallForProposals.jsx';
  let s = fs.readFileSync(p, 'utf8');
  s = s.replace("import api from '../api/axios.js';", "import { callSchedulesApi } from '../api/callSchedulesApi';");
  s = s.replace(
    "await api.put('/call-schedules', {\n        ...form,\n        is_published: form.is_published ? 1 : 0,\n      });",
    "await callSchedulesApi.save({\n        ...form,\n        is_published: form.is_published ? 1 : 0,\n      });"
  );
  s = s.replace("await api.delete(`/call-schedules/${confirmDelete.id}`);", "await callSchedulesApi.remove(confirmDelete.id);");
  fs.writeFileSync(p, s);
}

{
  const p = 'pages/Reports.jsx';
  let s = fs.readFileSync(p, 'utf8');
  s = s.replace("import api from '../api/axios.js';", "import { reportsApi } from '../api/reportsApi';");
  s = s.replace(
    "Promise.all([\n      api.get(`/reports/stats${qs}`),\n      api.get(`/reports/by-department${qs}`),\n      api.get(`/reports/monthly-trend${year ? `?year=${year}` : ''}`),\n      api.get('/reports/budget-distribution'),\n      api.get(`/reports/turnaround${qs}`),\n    ])",
    "Promise.all([\n      reportsApi.stats(Object.fromEntries(q)),\n      reportsApi.byDepartment(Object.fromEntries(q)),\n      reportsApi.monthlyTrend(year ? { year } : {}),\n      reportsApi.budgetDistribution(),\n      reportsApi.turnaround(Object.fromEntries(q)),\n    ])"
  );
  s = s.replace(
    "window.open(`/api/reports/export-excel${qs}`, '_blank');",
    "window.open(reportsApi.exportExcelUrl(Object.fromEntries(q)), '_blank');"
  );
  fs.writeFileSync(p, s);
}

console.log('done');
