import React, { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { App as AntApp, ConfigProvider } from 'antd';
import 'antd/dist/reset.css';
import './index.css';
import { ShellLayout } from './shell';
import { api } from './lib';
import WorkdayPage from './pages/WorkdayPage';
import SharedDrivePage from './pages/SharedDrivePage';
import PaperFilePage from './pages/PaperFilePage';
import SearchPage from './pages/SearchPage';
import SamplesPage from './pages/SamplesPage';

const MENU_ITEMS = [
  {
    key: 'bringing-files-in',
    label: 'Bringing Files In',
    children: [
      { key: 'workday', label: 'Workday Deliveries' },
      { key: 'shared-drive', label: 'Shared Drive Move' },
      { key: 'paper-files', label: 'Paper File Review' },
    ],
  },
  { key: 'search', label: 'Search Documents' },
  { key: 'samples', label: 'Sample Files' },
];

const ROUTES = ['workday', 'shared-drive', 'paper-files', 'search', 'samples'];

function routeFromHash() {
  const key = window.location.hash.replace(/^#\/?/, '');
  return ROUTES.includes(key) ? key : 'workday';
}

function Workbench() {
  const [route, setRoute] = useState(routeFromHash);
  const [loom, setLoom] = useState(null);
  const [inv, setInv] = useState(null);
  const [samples, setSamples] = useState([]);
  const [book, setBook] = useState(null);
  const [docs, setDocs] = useState([]);
  const [confirmed, setConfirmed] = useState(null);
  const [recon, setRecon] = useState(null);

  const refreshLoom = useCallback(() => {
    api('/api/loom/status').then(setLoom).catch(() => {});
  }, []);

  useEffect(() => {
    const onHash = () => setRoute(routeFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    refreshLoom();
    api('/api/migration/inventory').then(setInv).catch(() => {});
    api('/api/samples').then((d) => setSamples(d.files || [])).catch(() => {});
    api('/api/pfile/booklet')
      .then((b) => {
        setBook(b);
        setDocs(b.docs || []);
      })
      .catch(() => {});
  }, [refreshLoom]);

  const pages = {
    workday: <WorkdayPage loom={loom} refreshLoom={refreshLoom} />,
    'shared-drive': <SharedDrivePage inv={inv} recon={recon} setRecon={setRecon} loom={loom} />,
    'paper-files': <PaperFilePage book={book} docs={docs} setDocs={setDocs} confirmed={confirmed} setConfirmed={setConfirmed} loom={loom} />,
    search: <SearchPage inv={inv} />,
    samples: <SamplesPage samples={samples} />,
  };

  return (
    <ShellLayout
      menuItems={MENU_ITEMS}
      selectedKey={route}
      onSelect={(key) => {
        window.location.hash = `/${key}`;
      }}
      loom={loom}
    >
      {pages[route]}
    </ShellLayout>
  );
}

createRoot(document.getElementById('root')).render(
  <ConfigProvider>
    <AntApp>
      <Workbench />
    </AntApp>
  </ConfigProvider>,
);
