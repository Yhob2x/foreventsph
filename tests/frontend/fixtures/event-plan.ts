import type { Plan, PlanCard, PlanSupplier, PlanTask } from '@/lib/event-plans'
import { supplierSchema } from '@/lib/public/discovery'

/** Synthetic plan for tests only — not a real event, person or supplier. */
export const PLAN_ID = '01JFAKEPLAN000000000000000'
const wedding = { slug: 'wedding', name: 'Wedding' }

export function createPlanSummary(overrides: Partial<PlanCard> = {}): PlanCard {
  return {
    id: PLAN_ID, title: 'Garden wedding', role: 'owner', owner_name: 'Bea Santos', organizer_name: null, next_task: null, event_type: wedding, theme: null, colors: [], cover: null,
    event_date: '2099-06-12', is_date_confirmed: true, days_left: 120, location: { slug: 'kabankalan-city', name: 'City of Kabankalan' },
    guest_count: 100, budget_total: '200000.00', currency: 'PHP', progress: { done: 1, total: 3, percent: 33 },
    publication: { state: 'private' }, updated_at: '2026-12-24T08:00:00+08:00', ...overrides,
  }
}

export const createTask = (id: string, title: string, overrides: Partial<PlanTask> = {}): PlanTask => ({
  id, title, category: 'Venue', priority: 'normal', supplier_category: null, notes: null, due_date: null, follows_event_date: false, assignee: null, completed_at: null, ...overrides,
})

export const planSupplier = supplierSchema.parse({ slug: 'bloom-studio', name: 'Bloom Studio', contact: { messenger_url: 'https://m.me/bloom' } })
export const createPlanSupplier = (overrides: Partial<PlanSupplier> = {}): PlanSupplier => ({
  id: 'row1', category: { slug: 'florist', name: 'Florist' }, status: 'shortlisted', is_from_copy: false, available: true, supplier: planSupplier,
  serves_location: true, notes: null, inquiry: null, ...overrides,
})

export function createPlan(overrides: Partial<Plan> = {}): Plan {
  return {
    ...createPlanSummary(),
    description: null, style: null, setting: null, venue_name: null, is_budget_flexible: false,
    tasks: [
      createTask('t1', 'Book the venue', { due_date: '2020-01-05' }),
      createTask('t2', 'Visit the venue', { completed_at: '2026-12-20T08:00:00+08:00' }),
      createTask('t3', 'Order the cake', { category: 'Food' }),
    ],
    milestones: [{ id: 'm1', kind: 'milestone', title: 'Final head count', notes: null, due_date: '2099-05-12', follows_event_date: true, is_confirmed: false, completed_at: null }],
    run_sheet: [
      { id: 'r1', starts_at: '14:00', ends_at: '15:00', is_next_day: false, title: 'Ceremony', responsible: 'Ana Reyes', location: 'Chapel', notes: null, status: 'pending' },
      { id: 'r2', starts_at: '15:00', ends_at: null, is_next_day: false, title: 'Photos', responsible: null, location: null, notes: null, status: 'pending' },
      { id: 'r3', starts_at: '15:00', ends_at: null, is_next_day: false, title: 'Cocktails', responsible: null, location: null, notes: null, status: 'pending' },
    ],
    budget: {
      items: [{ id: 'b1', name: 'Catering', supplier_category: null, planned_amount: '90000.00', quoted_amount: '92000.00', actual_amount: '95000.00', paid_amount: '20000.00', difference: '-5000.00', payment_status: 'partial', quote_notes: null, is_over: true }],
      planned: '90000.00', unplanned: '110000.00', is_overplanned: false, actual: '95000.00', remaining: '105000.00', is_overspent: false,
      quoted: '92000.00', paid_total: '20000.00', to_pay: '75000.00', used_percent: 47,
      payments: [{ id: 'pay1', description: 'Catering deposit', amount: '20000.00', paid_on: '2026-12-01', budget_item: 'b1', notes: null }],
    },
    guests: { rows: 2, seats: 5, attending: 4, maybe: 0, declined: 0, waiting: 1, not_invited: 0, attended: 0 },
    documents: [
      { id: 'd1', name: 'Catering quotation', file_name: 'Catering quotation.pdf', category: 'quotation', size_bytes: 240000, task: null, budget_item: 'b1', uploaded_by: 'Bea Santos', uploaded_at: '2026-12-20T08:00:00+08:00', can_delete: true },
      { id: 'd2', name: 'Venue contract', file_name: 'Venue contract.pdf', category: 'contract', size_bytes: 1500000, task: 't1', budget_item: null, uploaded_by: 'Ana Reyes', uploaded_at: '2026-12-21T08:00:00+08:00', can_delete: false },
    ],
    suppliers: [createPlanSupplier()],
    inspirations: [{ id: 'i1', title: 'Long table', group: 'Reception', notes: null, link_url: null, supplier_category: null, is_photo: false, photo: null }],
    people: [
      { id: null, user: 'u1', name: 'Bea Santos', role: 'owner', pending: false },
      { id: 'p2', user: 'u2', name: 'Ana Reyes', role: 'editor', pending: false },
    ],
    activities: [{ action: 'tasks.completed', subject: 'Visit the venue', by: 'Ana Reyes', at: '2026-12-20T08:00:00+08:00' }],
    source: null,
    ...overrides,
  }
}

/** What the server sends a viewer: no costs, notes or inquiries, and fewer activities. */
export function createViewerPlan(): Plan {
  const plan = createPlan({ role: 'viewer' })
  return {
    ...plan,
    budget: { items: [{ id: 'b1', name: 'Catering', supplier_category: null, planned_amount: '90000.00' }], planned: '90000.00', unplanned: '110000.00', is_overplanned: false },
    suppliers: plan.suppliers.map(({ notes: _notes, inquiry: _inquiry, ...row }) => row),
  }
}
