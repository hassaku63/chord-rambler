// Package httpapi holds the HTTP handlers. A handler decodes the request,
// calls the engine and encodes the answer; it holds no domain logic.
package httpapi

import (
	"encoding/json"
	"log/slog"
	"net/http"

	"github.com/hassaku63/chord-rambler/backend/internal/catalog"
)

// APIPrefix is the path every operation of the contract lives under; it is
// the server URL of docs/api/openapi.yaml.
const APIPrefix = "/api/v1"

// Version is the build's version, set at link time (see the Makefile).
var Version = "dev"

// Deps are the things the handlers need from outside.
type Deps struct {
	Logger *slog.Logger
	// Transitions is the catalogue of function transitions the candidates
	// are ordered by, loaded once when the server starts.
	Transitions catalog.FunctionTransitions
	// Associations is the catalogue of associations the impressions of the
	// explanations come from, loaded once when the server starts. Its zero
	// value gives no impression.
	Associations catalog.Associations
	// Stocks is the catalogue of stock progressions the readings name, loaded
	// once when the server starts. Its zero value names none.
	Stocks catalog.Stocks
}

// route is one operation of the API: a method, a path below APIPrefix and
// its handler.
type route struct {
	method  string
	path    string
	handler func(*api) http.HandlerFunc
}

// routes lists every operation the server offers. The contract lists the
// same operations; a test keeps the two in step.
var routes = []route{
	{method: http.MethodGet, path: "/health", handler: (*api).health},
	{method: http.MethodPost, path: "/progressions/readings", handler: (*api).readings},
	{method: http.MethodPost, path: "/progressions/notes", handler: (*api).notes},
	{method: http.MethodPost, path: "/progressions/next-candidates", handler: (*api).nextCandidates},
	{method: http.MethodPost, path: "/progressions/slot-candidates", handler: (*api).slotCandidates},
	{method: http.MethodPost, path: "/variations", handler: (*api).variations},
}

type api struct {
	logger       *slog.Logger
	transitions  catalog.FunctionTransitions
	associations catalog.Associations
	stocks       catalog.Stocks
	mux          *http.ServeMux
}

// NewHandler returns the API's handler with every route registered.
func NewHandler(deps Deps) http.Handler {
	a := &api{
		logger: deps.Logger, transitions: deps.Transitions, associations: deps.Associations, stocks: deps.Stocks,
		mux: http.NewServeMux(),
	}
	for _, r := range routes {
		a.mux.HandleFunc(r.method+" "+APIPrefix+r.path, r.handler(a))
	}
	return a
}

// ServeHTTP answers a request no route matches with a problem document
// instead of the mux's plain text, keeping its status and Allow header.
func (a *api) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	handler, pattern := a.mux.Handler(r)
	if pattern != "" {
		handler.ServeHTTP(w, r)
		return
	}

	probe := &statusProbe{header: http.Header{}, status: http.StatusOK}
	handler.ServeHTTP(probe, r)
	if allow := probe.header.Get("Allow"); allow != "" {
		w.Header().Set("Allow", allow)
	}
	a.writeProblem(w, probe.status, "")
}

type healthResponse struct {
	Status  string `json:"status"`
	Version string `json:"version"`
}

func (a *api) health() http.HandlerFunc {
	return func(w http.ResponseWriter, _ *http.Request) {
		a.writeJSON(w, http.StatusOK, "application/json", healthResponse{Status: "ok", Version: Version})
	}
}

// problem is an RFC 9457 problem document.
type problem struct {
	Title  string `json:"title"`
	Status int    `json:"status"`
	Detail string `json:"detail,omitempty"`
	// Slot is the slot (counted from 0) the problem is in, set only when it is in one.
	Slot *int `json:"slot,omitempty"`
}

func (a *api) writeProblem(w http.ResponseWriter, status int, detail string) {
	a.writeProblemIn(w, status, detail, nil)
}

// writeProblemIn is writeProblem for a problem that is in one slot.
func (a *api) writeProblemIn(w http.ResponseWriter, status int, detail string, slot *int) {
	a.writeJSON(w, status, "application/problem+json",
		problem{Title: http.StatusText(status), Status: status, Detail: detail, Slot: slot})
}

func (a *api) writeJSON(w http.ResponseWriter, status int, contentType string, body any) {
	w.Header().Set("Content-Type", contentType)
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(body); err != nil {
		a.logger.Error("encoding the response failed", "error", err)
	}
}

// statusProbe records the status and headers a handler writes and drops the body.
type statusProbe struct {
	header http.Header
	status int
}

func (p *statusProbe) Header() http.Header         { return p.header }
func (p *statusProbe) Write(b []byte) (int, error) { return len(b), nil }
func (p *statusProbe) WriteHeader(status int)      { p.status = status }
