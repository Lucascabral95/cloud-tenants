package httpserver

type ErrorResponse struct {
	Code          string `json:"code" example:"VALIDATION_ERROR"`
	Message       string `json:"message" example:"Request body is invalid."`
	CorrelationID string `json:"correlation_id" example:"corr_123"`
}

type RegisterCompanyRequest struct {
	CompanyName string `json:"company_name" example:"Acme Operations"`
	FullName    string `json:"full_name" example:"Lucas Cabral"`
	Email       string `json:"email" example:"owner@acme-ops.test"`
	Password    string `json:"password" example:"CloudTenants1!"`
	PlanCode    string `json:"plan_code" example:"FREE"`
}

type SagaAcceptedResponse struct {
	SagaID        string `json:"saga_id" example:"saga_123"`
	Status        string `json:"status" example:"ACCEPTED"`
	CorrelationID string `json:"correlation_id" example:"corr_123"`
}

type LoginRequest struct {
	Email      string `json:"email" example:"owner@acme-ops.test"`
	Password   string `json:"password" example:"CloudTenants1!"`
	TenantSlug string `json:"tenant_slug" example:"acme-ops"`
}

type AuthSessionResponse struct {
	AccessToken string         `json:"access_token" example:"eyJhbGciOi..."`
	ExpiresIn   int            `json:"expires_in" example:"900"`
	User        SwaggerUser    `json:"user"`
	Tenant      SwaggerTenant  `json:"tenant"`
	Roles       []string       `json:"roles" example:"OWNER"`
	Metadata    map[string]any `json:"metadata,omitempty"`
}

type RefreshSessionResponse struct {
	AccessToken string `json:"access_token" example:"eyJhbGciOi..."`
	ExpiresIn   int    `json:"expires_in" example:"900"`
}

type IdentityResponse struct {
	User   SwaggerUser   `json:"user"`
	Tenant SwaggerTenant `json:"tenant"`
	Roles  []string      `json:"roles" example:"OWNER"`
}

type SwaggerUser struct {
	ID       string `json:"id" example:"usr_123"`
	Email    string `json:"email" example:"owner@acme-ops.test"`
	FullName string `json:"full_name" example:"Lucas Cabral"`
}

type SwaggerTenant struct {
	ID     string `json:"id" example:"tenant_123"`
	Slug   string `json:"slug" example:"acme-ops"`
	Name   string `json:"name" example:"Acme Operations"`
	Status string `json:"status" example:"ACTIVE"`
}

type OnboardingStatusResponse struct {
	SagaID        string `json:"saga_id" example:"saga_123"`
	Status        string `json:"status" example:"COMPLETED"`
	CorrelationID string `json:"correlation_id" example:"corr_123"`
}

type DashboardSummaryResponse struct {
	User           SwaggerUser          `json:"user"`
	Tenant         SwaggerTenant        `json:"tenant"`
	Roles          []string             `json:"roles"`
	ProjectStats   ProjectStats         `json:"project_stats"`
	RecentProjects []Project            `json:"recent_projects"`
	Usage          UsageSummaryResponse `json:"usage"`
	AuditLogs      []AuditLog           `json:"audit_logs"`
	Alerts         []DashboardAlert     `json:"alerts"`
}

type ProjectStats struct {
	Total     int64 `json:"total" example:"3"`
	Active    int64 `json:"active" example:"3"`
	Archived  int64 `json:"archived" example:"0"`
	AtRisk    int64 `json:"at_risk" example:"0"`
	Blocked   int64 `json:"blocked" example:"0"`
	Overdue   int64 `json:"overdue" example:"0"`
	Completed int64 `json:"completed" example:"0"`
}

type DashboardAlert struct {
	Code     string `json:"code" example:"USAGE_THRESHOLD"`
	Severity string `json:"severity" example:"WARNING"`
	Message  string `json:"message" example:"A usage metric is above 80 percent."`
	Metric   string `json:"metric,omitempty" example:"monthly_requests"`
	Count    int64  `json:"count,omitempty" example:"1"`
}

type Project struct {
	ID          string   `json:"id" example:"project_123"`
	TenantID    string   `json:"tenant_id" example:"tenant_123"`
	Name        string   `json:"name" example:"Customer portal"`
	Description string   `json:"description" example:"Tenant-facing customer portal"`
	Status      string   `json:"status" example:"ACTIVE"`
	Priority    string   `json:"priority" example:"MEDIUM"`
	Health      string   `json:"health" example:"ON_TRACK"`
	Labels      []string `json:"labels" example:"api,onboarding"`
	DueDate     string   `json:"due_date,omitempty" example:"2026-05-31"`
	CreatedAt   string   `json:"created_at" example:"2026-05-15T12:00:00Z"`
	UpdatedAt   string   `json:"updated_at" example:"2026-05-15T12:00:00Z"`
}

type ProjectListResponse struct {
	Items      []Project `json:"items"`
	NextCursor string    `json:"next_cursor,omitempty" example:"cursor_123"`
}

type CreateProjectRequest struct {
	Name        string   `json:"name" example:"Customer portal"`
	Description string   `json:"description" example:"Tenant-facing customer portal"`
	Priority    string   `json:"priority" example:"MEDIUM"`
	DueDate     string   `json:"due_date,omitempty" example:"2026-05-31"`
	Labels      []string `json:"labels" example:"api,onboarding"`
}

type UpdateProjectRequest struct {
	Name        string   `json:"name,omitempty" example:"Customer portal"`
	Description string   `json:"description,omitempty" example:"Updated operational context"`
	Status      string   `json:"status,omitempty" example:"ACTIVE"`
	Priority    string   `json:"priority,omitempty" example:"URGENT"`
	Health      string   `json:"health,omitempty" example:"AT_RISK"`
	DueDate     string   `json:"due_date,omitempty" example:"2026-06-15"`
	Labels      []string `json:"labels,omitempty" example:"api,risk"`
}

type ProjectLabelRequest struct {
	Name  string `json:"name" example:"risk"`
	Color string `json:"color" example:"#f59e0b"`
}

type ProjectLabel struct {
	ID    string `json:"id" example:"label_123"`
	Name  string `json:"name" example:"risk"`
	Color string `json:"color" example:"#f59e0b"`
}

type ProjectLabelListResponse struct {
	Items []ProjectLabel `json:"items"`
}

type ProjectTaskRequest struct {
	Title  string `json:"title" example:"Confirm onboarding flow"`
	Status string `json:"status" example:"OPEN"`
}

type ProjectNoteRequest struct {
	Body string `json:"body" example:"Waiting for Stripe webhook confirmation."`
}

type ProjectMemberRequest struct {
	UserID string `json:"user_id" example:"usr_123"`
	Role   string `json:"role" example:"MEMBER"`
}

type UsageSummaryResponse struct {
	TenantID string        `json:"tenant_id" example:"tenant_123"`
	Period   string        `json:"period" example:"2026-05"`
	ResetAt  string        `json:"reset_at" example:"2026-05-31T23:59:59Z"`
	Metrics  []UsageMetric `json:"metrics"`
}

type UsageMetric struct {
	Metric       string `json:"metric" example:"monthly_requests"`
	CurrentUsage int64  `json:"current_usage" example:"115"`
	Limit        int64  `json:"limit" example:"1000"`
	IsUnlimited  bool   `json:"is_unlimited" example:"false"`
}

type UsageEventListResponse struct {
	Items      []UsageEvent `json:"items"`
	NextCursor string       `json:"next_cursor,omitempty" example:"cursor_123"`
}

type UsageEvent struct {
	ID        string `json:"id" example:"usage_evt_123"`
	TenantID  string `json:"tenant_id" example:"tenant_123"`
	Metric    string `json:"metric" example:"monthly_requests"`
	Amount    int64  `json:"amount" example:"1"`
	Source    string `json:"source" example:"GET /api/v1/projects"`
	SourceID  string `json:"source_id" example:"corr_123"`
	CreatedAt string `json:"created_at" example:"2026-05-15T12:00:00Z"`
}

type BillingSummaryResponse struct {
	TenantID     string         `json:"tenant_id" example:"tenant_123"`
	Subscription Subscription   `json:"subscription"`
	PlanLimits   []UsageMetric  `json:"plan_limits"`
	Features     map[string]any `json:"features"`
}

type Subscription struct {
	ID           string `json:"id" example:"sub_123"`
	PlanCode     string `json:"plan_code" example:"FREE"`
	Status       string `json:"status" example:"ACTIVE"`
	BillingCycle string `json:"billing_cycle" example:"MONTHLY"`
	RenewsAt     string `json:"renews_at" example:"2026-05-31T23:59:59Z"`
}

type BillingPlanListResponse struct {
	Items []BillingPlan `json:"items"`
}

type BillingPlan struct {
	Code        string         `json:"code" example:"PRO"`
	Name        string         `json:"name" example:"Pro"`
	PriceCents  int64          `json:"price_cents" example:"2000"`
	Currency    string         `json:"currency" example:"USD"`
	Interval    string         `json:"interval" example:"MONTHLY"`
	Limits      []UsageMetric  `json:"limits"`
	Features    map[string]any `json:"features"`
	Description string         `json:"description" example:"Growth plan for scaling product teams."`
}

type InvoiceListResponse struct {
	Items []Invoice `json:"items"`
}

type Invoice struct {
	ID            string `json:"id" example:"inv_123"`
	Status        string `json:"status" example:"PAID"`
	SubtotalCents int64  `json:"subtotal_cents" example:"2000"`
	TaxCents      int64  `json:"tax_cents" example:"0"`
	TotalCents    int64  `json:"total_cents" example:"2000"`
	Currency      string `json:"currency" example:"USD"`
	ProviderID    string `json:"provider_invoice_id,omitempty" example:"in_123"`
	IssuedAt      string `json:"issued_at" example:"2026-05-15T12:00:00Z"`
}

type CheckoutRequest struct {
	TargetPlanCode string `json:"target_plan_code" example:"PRO"`
}

type CheckoutResponse struct {
	CheckoutURL       string `json:"checkoutUrl" example:"https://checkout.stripe.com/c/pay/cs_test_123"`
	CheckoutSessionID string `json:"checkoutSessionId" example:"cs_test_123"`
	TargetPlanCode    string `json:"targetPlanCode" example:"PRO"`
	Status            string `json:"status" example:"CHECKOUT_REQUIRED"`
}

type PortalResponse struct {
	PortalURL string `json:"portalUrl" example:"https://billing.stripe.com/p/session/test_123"`
}

type UpgradeRequest struct {
	TargetPlanCode string `json:"target_plan_code" example:"PRO"`
}

type UpgradeResponse struct {
	SubscriptionID   string `json:"subscription_id" example:"sub_123"`
	PreviousPlanCode string `json:"previousPlanCode" example:"FREE"`
	NewPlanCode      string `json:"newPlanCode" example:"PRO"`
	Status           string `json:"status" example:"ACTIVE"`
}

type StripeWebhookResponse struct {
	Received    bool   `json:"received" example:"true"`
	PlanChanged bool   `json:"planChanged" example:"true"`
	TenantID    string `json:"tenantId,omitempty" example:"tenant_123"`
	PlanCode    string `json:"planCode,omitempty" example:"PRO"`
	UsageSynced bool   `json:"usageSynced,omitempty" example:"true"`
}

type AuditLogListResponse struct {
	Items      []AuditLog `json:"items"`
	NextCursor string     `json:"next_cursor,omitempty" example:"cursor_123"`
}

type AuditLog struct {
	ID            string         `json:"id" example:"audit_123"`
	TenantID      string         `json:"tenant_id" example:"tenant_123"`
	ActorUserID   string         `json:"actor_user_id" example:"usr_123"`
	Action        string         `json:"action" example:"PROJECT_CREATED"`
	EntityType    string         `json:"entity_type" example:"project"`
	EntityID      string         `json:"entity_id" example:"project_123"`
	CorrelationID string         `json:"correlation_id" example:"corr_123"`
	TraceID       string         `json:"trace_id,omitempty" example:"trace_123"`
	CreatedAt     string         `json:"created_at" example:"2026-05-15T12:00:00Z"`
	Metadata      map[string]any `json:"metadata,omitempty"`
}

type AuditFacetsResponse struct {
	Actions     []string      `json:"actions" example:"PROJECT_CREATED,PROJECT_UPDATED"`
	EntityTypes []string      `json:"entity_types" example:"project,billing"`
	Actors      []SwaggerUser `json:"actors"`
}

// swaggerRegisterCompany documents POST /auth/register-company.
//
// @Summary Start tenant onboarding for a new company
// @Tags Auth
// @Accept json
// @Produce json
// @Param Idempotency-Key header string false "Idempotency key"
// @Param X-Correlation-Id header string false "Correlation ID"
// @Param payload body RegisterCompanyRequest true "Company registration payload"
// @Success 202 {object} SagaAcceptedResponse
// @Failure 400 {object} ErrorResponse
// @Router /auth/register-company [post]
func swaggerRegisterCompany() {}

// swaggerLogin documents POST /auth/login.
//
// @Summary Authenticate a user
// @Tags Auth
// @Accept json
// @Produce json
// @Param X-Correlation-Id header string false "Correlation ID"
// @Param payload body LoginRequest true "Login payload"
// @Success 200 {object} AuthSessionResponse
// @Failure 401 {object} ErrorResponse
// @Router /auth/login [post]
func swaggerLogin() {}

// swaggerRefresh documents POST /auth/refresh.
//
// @Summary Rotate refresh token and issue a new access token
// @Tags Auth
// @Produce json
// @Param X-Correlation-Id header string false "Correlation ID"
// @Success 200 {object} RefreshSessionResponse
// @Failure 401 {object} ErrorResponse
// @Router /auth/refresh [post]
func swaggerRefresh() {}

// swaggerLogout documents POST /auth/logout.
//
// @Summary Revoke the current refresh session
// @Tags Auth
// @Security BearerAuth
// @Success 204 "Session revoked"
// @Failure 401 {object} ErrorResponse
// @Router /auth/logout [post]
func swaggerLogout() {}

// swaggerMe documents GET /me.
//
// @Summary Return the current authenticated identity
// @Tags Auth
// @Security BearerAuth
// @Produce json
// @Success 200 {object} IdentityResponse
// @Failure 401 {object} ErrorResponse
// @Router /me [get]
func swaggerMe() {}

// swaggerOnboardingStatus documents GET /auth/onboarding-status/{saga_id}.
//
// @Summary Read tenant onboarding workflow status
// @Tags Auth
// @Produce json
// @Param saga_id path string true "Saga ID"
// @Success 200 {object} OnboardingStatusResponse
// @Failure 400 {object} ErrorResponse
// @Router /auth/onboarding-status/{saga_id} [get]
func swaggerOnboardingStatus() {}

// swaggerDashboardSummary documents GET /dashboard/summary.
//
// @Summary Return tenant operations dashboard summary
// @Tags Dashboard
// @Security BearerAuth
// @Produce json
// @Success 200 {object} DashboardSummaryResponse
// @Failure 401 {object} ErrorResponse
// @Router /dashboard/summary [get]
func swaggerDashboardSummary() {}

// swaggerListProjects documents GET /projects.
//
// @Summary List tenant projects
// @Tags Projects
// @Security BearerAuth
// @Produce json
// @Param status query string false "Project status"
// @Param priority query string false "Project priority"
// @Param label query string false "Project label"
// @Param cursor query string false "Pagination cursor"
// @Param page_size query int false "Page size"
// @Success 200 {object} ProjectListResponse
// @Failure 401 {object} ErrorResponse
// @Router /projects [get]
func swaggerListProjects() {}

// swaggerCreateProject documents POST /projects.
//
// @Summary Create a tenant project
// @Tags Projects
// @Security BearerAuth
// @Accept json
// @Produce json
// @Param Idempotency-Key header string false "Idempotency key"
// @Param payload body CreateProjectRequest true "Project creation payload"
// @Success 201 {object} Project
// @Failure 409 {object} ErrorResponse
// @Router /projects [post]
func swaggerCreateProject() {}

// swaggerListLabels documents GET /projects/labels.
//
// @Summary List project labels
// @Tags Projects
// @Security BearerAuth
// @Produce json
// @Success 200 {object} ProjectLabelListResponse
// @Router /projects/labels [get]
func swaggerListLabels() {}

// swaggerCreateLabel documents POST /projects/labels.
//
// @Summary Create a project label
// @Tags Projects
// @Security BearerAuth
// @Accept json
// @Produce json
// @Param payload body ProjectLabelRequest true "Project label payload"
// @Success 201 {object} ProjectLabel
// @Router /projects/labels [post]
func swaggerCreateLabel() {}

// swaggerGetProject documents GET /projects/{project_id}.
//
// @Summary Read a project
// @Tags Projects
// @Security BearerAuth
// @Produce json
// @Param project_id path string true "Project ID"
// @Success 200 {object} Project
// @Failure 404 {object} ErrorResponse
// @Router /projects/{project_id} [get]
func swaggerGetProject() {}

// swaggerUpdateProject documents PATCH /projects/{project_id}.
//
// @Summary Update a project
// @Tags Projects
// @Security BearerAuth
// @Accept json
// @Produce json
// @Param project_id path string true "Project ID"
// @Param payload body UpdateProjectRequest true "Project update payload"
// @Success 200 {object} Project
// @Failure 404 {object} ErrorResponse
// @Router /projects/{project_id} [patch]
func swaggerUpdateProject() {}

// swaggerArchiveProject documents POST /projects/{project_id}/archive.
//
// @Summary Archive a project
// @Tags Projects
// @Security BearerAuth
// @Produce json
// @Param project_id path string true "Project ID"
// @Success 200 {object} Project
// @Router /projects/{project_id}/archive [post]
func swaggerArchiveProject() {}

// swaggerRestoreProject documents POST /projects/{project_id}/restore.
//
// @Summary Restore an archived project
// @Tags Projects
// @Security BearerAuth
// @Produce json
// @Param project_id path string true "Project ID"
// @Success 200 {object} Project
// @Router /projects/{project_id}/restore [post]
func swaggerRestoreProject() {}

// swaggerCreateProjectTask documents POST /projects/{project_id}/tasks.
//
// @Summary Create or update a project task
// @Tags Projects
// @Security BearerAuth
// @Accept json
// @Produce json
// @Param project_id path string true "Project ID"
// @Param payload body ProjectTaskRequest true "Project task payload"
// @Success 200 {object} Project
// @Router /projects/{project_id}/tasks [post]
func swaggerCreateProjectTask() {}

// swaggerCreateProjectNote documents POST /projects/{project_id}/notes.
//
// @Summary Add a project note
// @Tags Projects
// @Security BearerAuth
// @Accept json
// @Produce json
// @Param project_id path string true "Project ID"
// @Param payload body ProjectNoteRequest true "Project note payload"
// @Success 200 {object} Project
// @Router /projects/{project_id}/notes [post]
func swaggerCreateProjectNote() {}

// swaggerAssignProjectMember documents POST /projects/{project_id}/members.
//
// @Summary Assign a project member
// @Tags Projects
// @Security BearerAuth
// @Accept json
// @Produce json
// @Param project_id path string true "Project ID"
// @Param payload body ProjectMemberRequest true "Project member payload"
// @Success 200 {object} Project
// @Router /projects/{project_id}/members [post]
func swaggerAssignProjectMember() {}

// swaggerCurrentUsage documents GET /usage/current.
//
// @Summary Read current tenant usage and plan limits
// @Tags Usage
// @Security BearerAuth
// @Produce json
// @Success 200 {object} UsageSummaryResponse
// @Router /usage/current [get]
func swaggerCurrentUsage() {}

// swaggerUsageEvents documents GET /usage/events.
//
// @Summary List usage events
// @Tags Usage
// @Security BearerAuth
// @Produce json
// @Param cursor query string false "Pagination cursor"
// @Param page_size query int false "Page size"
// @Success 200 {object} UsageEventListResponse
// @Router /usage/events [get]
func swaggerUsageEvents() {}

// swaggerBillingSummary documents GET /billing/summary.
//
// @Summary Read billing subscription summary
// @Tags Billing
// @Security BearerAuth
// @Produce json
// @Success 200 {object} BillingSummaryResponse
// @Router /billing/summary [get]
func swaggerBillingSummary() {}

// swaggerBillingPlans documents GET /billing/plans.
//
// @Summary List available billing plans
// @Tags Billing
// @Security BearerAuth
// @Produce json
// @Success 200 {object} BillingPlanListResponse
// @Router /billing/plans [get]
func swaggerBillingPlans() {}

// swaggerBillingInvoices documents GET /billing/invoices.
//
// @Summary List tenant billing invoices
// @Tags Billing
// @Security BearerAuth
// @Produce json
// @Success 200 {object} InvoiceListResponse
// @Router /billing/invoices [get]
func swaggerBillingInvoices() {}

// swaggerBillingCheckout documents POST /billing/checkout.
//
// @Summary Create a Stripe Checkout session
// @Tags Billing
// @Security BearerAuth
// @Accept json
// @Produce json
// @Param Idempotency-Key header string false "Idempotency key"
// @Param payload body CheckoutRequest true "Checkout payload"
// @Success 200 {object} CheckoutResponse
// @Failure 400 {object} ErrorResponse
// @Router /billing/checkout [post]
func swaggerBillingCheckout() {}

// swaggerBillingPortal documents POST /billing/portal.
//
// @Summary Create a Stripe Customer Portal session
// @Tags Billing
// @Security BearerAuth
// @Produce json
// @Success 200 {object} PortalResponse
// @Router /billing/portal [post]
func swaggerBillingPortal() {}

// swaggerBillingStripeWebhook documents POST /billing/stripe/webhook.
//
// @Summary Receive Stripe billing webhooks
// @Tags Billing
// @Accept json
// @Produce json
// @Param Stripe-Signature header string true "Stripe webhook signature"
// @Success 200 {object} StripeWebhookResponse
// @Failure 400 {object} ErrorResponse
// @Router /billing/stripe/webhook [post]
func swaggerBillingStripeWebhook() {}

// swaggerBillingUpgrade documents POST /billing/upgrade.
//
// @Summary Directly upgrade tenant billing plan
// @Tags Billing
// @Security BearerAuth
// @Accept json
// @Produce json
// @Param Idempotency-Key header string false "Idempotency key"
// @Param payload body UpgradeRequest true "Plan upgrade payload"
// @Success 200 {object} UpgradeResponse
// @Failure 503 {object} ErrorResponse
// @Router /billing/upgrade [post]
func swaggerBillingUpgrade() {}

// swaggerAuditLogs documents GET /audit/logs.
//
// @Summary List tenant audit logs
// @Tags Audit
// @Security BearerAuth
// @Produce json
// @Param action query string false "Audit action"
// @Param entity_type query string false "Entity type"
// @Param entity_id query string false "Entity ID"
// @Param actor_user_id query string false "Actor user ID"
// @Param correlation_id query string false "Correlation ID"
// @Param from query string false "Start timestamp"
// @Param to query string false "End timestamp"
// @Param cursor query string false "Pagination cursor"
// @Param page_size query int false "Page size"
// @Success 200 {object} AuditLogListResponse
// @Failure 403 {object} ErrorResponse
// @Router /audit/logs [get]
func swaggerAuditLogs() {}

// swaggerAuditFacets documents GET /audit/facets.
//
// @Summary List audit query facets
// @Tags Audit
// @Security BearerAuth
// @Produce json
// @Param from query string false "Start timestamp"
// @Param to query string false "End timestamp"
// @Success 200 {object} AuditFacetsResponse
// @Failure 403 {object} ErrorResponse
// @Router /audit/facets [get]
func swaggerAuditFacets() {}
