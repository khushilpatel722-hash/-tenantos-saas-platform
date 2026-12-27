import { NavLink } from 'react-router-dom';
import styled from 'styled-components';
import { Logo, Badge } from '../ui';
import { useTenant } from '../../hooks/useTenant';
import { useAuth } from '../../hooks/useAuth';
import { media } from '../../styles/theme';

const Aside = styled.aside`
  position: fixed;
  inset: 0 auto 0 0;
  width: ${({ theme }) => theme.layout.sidebarWidth};
  background: ${({ theme }) => theme.colors.navy800};
  color: #fff;
  display: flex;
  flex-direction: column;
  padding: 20px 14px;
  z-index: 30;
  transition: transform 0.2s ease;

  ${media.md} {
    transform: translateX(${({ $open }) => ($open ? '0' : '-100%')});
    box-shadow: ${({ $open }) => ($open ? '0 0 40px rgba(0,0,0,0.35)' : 'none')};
  }
`;

const Backdrop = styled.div`
  display: none;
  ${media.md} {
    display: ${({ $open }) => ($open ? 'block' : 'none')};
    position: fixed;
    inset: 0;
    background: rgba(var(--brand-darker-rgb), 0.45);
    z-index: 25;
  }
`;

const Workspace = styled.div`
  margin: 22px 4px 18px;
  padding: 12px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.08);

  p { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: rgba(255,255,255,0.5); }
  strong { display: block; font-size: 14px; margin: 4px 0 6px; overflow-wrap: anywhere; }
  code { font-size: 11.5px; color: ${({ theme }) => theme.colors.cyan400}; }
`;

const Nav = styled.nav`
  display: flex;
  flex-direction: column;
  gap: 2px;

  a {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    border-radius: 10px;
    color: rgba(255, 255, 255, 0.72);
    font-size: 14px;
    font-weight: 500;
    text-decoration: none;
  }
  a:hover { background: rgba(255, 255, 255, 0.06); color: #fff; }
  a.active { background: rgba(var(--brand-accent-light-rgb), 0.12); color: #fff; box-shadow: inset 3px 0 0 ${({ theme }) => theme.colors.cyan400}; }
  svg { width: 18px; height: 18px; flex-shrink: 0; }
`;

const Bottom = styled.div`
  margin-top: auto;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.45);
  padding: 0 8px;
`;

const icons = {
  dashboard: <path d="M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z" fill="currentColor" />,
  team: <path d="M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm0 2c-2.3 0-7 1.2-7 3.5V19h14v-2.5C15 14.2 10.3 13 8 13zm8 0c-.3 0-.6 0-1 .1 1.2.9 2 2 2 3.4V19h6v-2.5c0-2.3-4.7-3.5-7-3.5z" fill="currentColor" />,
  roles: <path d="M12 1 3 5v6c0 5.5 3.8 10.7 9 12 5.2-1.3 9-6.5 9-12V5l-9-4zm-1 14-3-3 1.4-1.4L11 12.2l4.6-4.6L17 9l-6 6z" fill="currentColor" />,
  projects: <path d="M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2z" fill="currentColor" />,
  profile: <path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm0 2c-4.4 0-8 2.2-8 5v3h16v-3c0-2.8-3.6-5-8-5z" fill="currentColor" />,
  settings: (
    <path
      d="M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.3 7.3 0 0 0-1.7-1L15 3h-4l-.4 2.9a7.3 7.3 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.6 7.6 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1c.5.4 1.1.7 1.7 1L11 21h4l.4-2.9c.6-.3 1.2-.6 1.7-1l2.5 1 2-3.5-2.2-1.6zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z"
      fill="currentColor"
    />
  ),
};

const Icon = ({ name }) => <svg viewBox="0 0 24 24" aria-hidden="true">{icons[name]}</svg>;

export default function Sidebar({ open, onClose }) {
  const { tenant, slug } = useTenant();
  const { can, canAny, features } = useAuth();

  return (
    <>
      <Backdrop $open={open} onClick={onClose} />
      <Aside $open={open} aria-label="Main navigation">
        <Logo light to="/app" />
        <Workspace>
          <p>Organization</p>
          <strong>{tenant?.name || slug}</strong>
          <Badge $tone="cyan" $dot $caps>{tenant?.status || '…'}</Badge>{' '}
          <code>{slug}</code>
        </Workspace>
        <Nav onClick={onClose}>
          <NavLink to="/app" end><Icon name="dashboard" />Dashboard</NavLink>
          {can('projects:view') && features.projects !== false && <NavLink to="/app/projects"><Icon name="projects" />Projects</NavLink>}
          {can('users:view') && <NavLink to="/app/team"><Icon name="team" />Team</NavLink>}
          {canAny('roles:view', 'roles:manage', 'features:manage') && <NavLink to="/app/roles"><Icon name="roles" />Roles &amp; access</NavLink>}
          <NavLink to="/app/profile"><Icon name="profile" />Profile</NavLink>
          <NavLink to="/app/settings"><Icon name="settings" />Settings</NavLink>
        </Nav>
        <Bottom>Isolated database · JWT secured</Bottom>
      </Aside>
    </>
  );
}
