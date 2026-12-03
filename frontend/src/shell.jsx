// Layout values mirror the Loom UI kernel 3.6.2 shell (Sidebar, Header, PageRenderer, RegionCard)
// so the workbench reads as part of the same platform.
import React, { useState } from 'react';
import { Button, Card, Dropdown, Layout, Menu, Space, Tabs, Tag, Typography } from 'antd';
import {
  DownOutlined,
  ExportOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  SyncOutlined,
  UpOutlined,
  UserOutlined,
} from '@ant-design/icons';

const { Sider, Header, Content } = Layout;
const SIDER_WIDTH = 240;
const SIDER_COLLAPSED_WIDTH = 60;

function openKeysFor(items, selectedKey) {
  return items.filter((item) => item.children?.some((child) => child.key === selectedKey)).map((item) => item.key);
}

function Sidebar({ items, selectedKey, onSelect }) {
  const [collapsed, setCollapsed] = useState(false);
  const [openKeys, setOpenKeys] = useState(() => openKeysFor(items, selectedKey));

  return (
    <div style={{ position: 'relative', display: 'flex', flexShrink: 0 }}>
      <Sider
        collapsed={collapsed}
        collapsedWidth={SIDER_COLLAPSED_WIDTH}
        width={SIDER_WIDTH}
        style={{ height: '100%', overflow: 'auto', background: '#fff', borderRight: '1px solid #f0f0f0' }}
      >
        <div
          style={{
            padding: '14px 16px 10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid #f0f0f0',
            minHeight: 48,
          }}
        >
          {!collapsed && (
            <span
              style={{
                fontSize: 14,
                fontWeight: 700,
                letterSpacing: '0.12em',
                color: '#0d1a2d',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                fontFamily: '"Georgia", "Times New Roman", serif',
                textTransform: 'uppercase',
              }}
            >
              Data Platform
            </span>
          )}
          <span
            onClick={() => setCollapsed((c) => !c)}
            style={{ cursor: 'pointer', fontSize: 16, color: '#999', marginLeft: collapsed ? 'auto' : 0, display: 'flex' }}
          >
            {collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
          </span>
        </div>
        <Menu
          mode="inline"
          selectedKeys={[selectedKey]}
          openKeys={collapsed ? [] : openKeys}
          onOpenChange={setOpenKeys}
          onClick={({ key }) => onSelect(key)}
          items={items}
          inlineCollapsed={collapsed}
          style={{ borderRight: 0 }}
        />
      </Sider>
    </div>
  );
}

function TopHeader({ loom }) {
  const userItems = [{ key: 'user', label: loom?.subject || 'huatai_admin', icon: <UserOutlined />, disabled: true }];
  return (
    <Header
      style={{
        background: '#fff',
        padding: '0 24px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottom: '1px solid #f0f0f0',
        height: 48,
        lineHeight: '48px',
      }}
    >
      <div />
      <Space size={12} align="center" style={{ lineHeight: 'normal' }}>
        {loom ? (
          <Tag color={loom.reachable ? 'success' : 'warning'} style={{ marginInlineEnd: 0 }}>
            {loom.reachable ? 'Connected to SmartDocs' : 'Ready (local queue)'}
          </Tag>
        ) : (
          <Tag icon={<SyncOutlined spin />} style={{ marginInlineEnd: 0 }}>
            Checking SmartDocs…
          </Tag>
        )}
        {loom?.loom_fe_url && (
          <Button type="link" size="small" icon={<ExportOutlined />} href={loom.loom_fe_url} target="_blank">
            Open SmartDocs Archive
          </Button>
        )}
        <Dropdown menu={{ items: userItems }} placement="bottomRight" trigger={['click']}>
          <UserOutlined style={{ fontSize: 18, color: '#262626', cursor: 'pointer' }} />
        </Dropdown>
      </Space>
    </Header>
  );
}

export function ShellLayout({ menuItems, selectedKey, onSelect, loom, children }) {
  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Layout>
        <Sidebar items={menuItems} selectedKey={selectedKey} onSelect={onSelect} />
        <Layout style={{ display: 'flex', flexDirection: 'column' }}>
          <TopHeader loom={loom} />
          <Content style={{ padding: 16, overflow: 'auto', flex: 1, background: '#f5f5f5' }}>{children}</Content>
        </Layout>
      </Layout>
    </Layout>
  );
}

export function Page({ title, description, children }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, height: '100%' }}>
      <div style={{ flexShrink: 0, display: 'flex', alignItems: 'stretch', gap: 12, padding: '12px 16px' }}>
        <div style={{ width: 4, flexShrink: 0, borderRadius: 2, background: '#91caff' }} />
        <div>
          <Typography.Title level={4} style={{ margin: 0 }}>
            {title}
          </Typography.Title>
          {description && (
            <Typography.Text type="secondary" style={{ marginTop: 4, display: 'block' }}>
              {description}
            </Typography.Text>
          )}
        </div>
      </div>
      {children}
      <Typography.Text type="secondary" style={{ fontSize: 12, textAlign: 'center', marginTop: 4 }}>
        Powered by PFCC 2026
      </Typography.Text>
    </div>
  );
}

const regionTitleStyle = {
  fontFamily: '"Segoe UI", "Helvetica Neue", Arial, sans-serif',
  fontSize: 18,
  fontWeight: 700,
  lineHeight: 1.2,
  letterSpacing: '-0.01em',
  color: '#1f1f1f',
};

export function Region({ title, tabs, defaultCollapsed = false, extra, children }) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const toggle = (
    <span style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
      {extra}
      <Button
        type="text"
        size="small"
        icon={collapsed ? <DownOutlined /> : <UpOutlined />}
        onClick={(e) => {
          e.stopPropagation();
          setCollapsed((c) => !c);
        }}
      />
    </span>
  );
  return (
    <Card
      title={<div style={regionTitleStyle}>{title}</div>}
      extra={toggle}
      size="small"
      style={{ marginBottom: 0 }}
      styles={{ body: { padding: collapsed ? 0 : undefined, display: collapsed ? 'none' : undefined } }}
    >
      {tabs ? <Tabs items={tabs} /> : children}
    </Card>
  );
}

export const monoStyle = { fontFamily: "SFMono-Regular, Consolas, 'Liberation Mono', Menlo, monospace" };

export function CodeBlock({ children }) {
  return (
    <pre
      style={{
        ...monoStyle,
        fontSize: 12,
        background: '#fafafa',
        border: '1px solid #f0f0f0',
        borderRadius: 6,
        padding: 12,
        margin: 0,
        overflow: 'auto',
        maxHeight: 360,
        whiteSpace: 'pre-wrap',
      }}
    >
      {children}
    </pre>
  );
}
