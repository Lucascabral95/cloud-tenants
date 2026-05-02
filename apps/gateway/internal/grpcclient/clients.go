package grpcclient

type Endpoints struct {
	Auth         string
	Tenant       string
	Billing      string
	Usage        string
	Project      string
	Audit        string
	Orchestrator string
}

type Clients struct {
	Endpoints Endpoints
}

func New(endpoints Endpoints) Clients {
	return Clients{Endpoints: endpoints}
}
