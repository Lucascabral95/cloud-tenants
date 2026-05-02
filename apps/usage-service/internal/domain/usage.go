package domain

type Metric string

const (
	MetricMonthlyRequests Metric = "MONTHLY_REQUESTS"
	MetricProjects        Metric = "PROJECTS"
	MetricUsers           Metric = "USERS"
)

type PlanLimits struct {
	PlanCode        string
	MaxProjects     int64
	MaxUsers        int64
	MonthlyRequests int64
}

type QuotaDecision struct {
	Allowed      bool
	CurrentUsage int64
	Limit        int64
	Reason       string
}
