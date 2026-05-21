import { ModernSidebarComponent } from '../components/modern-sidebar.component';

/**
 * AuditQuest sidebar component.
 *
 * AQ uses the modern UI (non-AngularJS). All sidebar logic lives in the shared
 * `ModernSidebarComponent` base class — this subclass exists only so callers
 * can keep importing `AQSidebarComponent` symbolically.
 */
export class AQSidebarComponent extends ModernSidebarComponent {}
