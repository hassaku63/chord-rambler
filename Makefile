.DEFAULT_GOAL := help

BACKEND := backend
FRONTEND := frontend
# Override when the local toolchain lacks the coverage tools: make check GOTEST_FLAGS=-race
GOTEST_FLAGS ?= -race -cover
VERSION ?= $(shell git describe --tags --always --dirty 2>/dev/null || echo dev)
# The images take the Go and Node versions from .tool-versions.
GO_VERSION := $(shell awk '$$1 == "golang" { print $$2 }' .tool-versions)
NODE_VERSION := $(shell awk '$$1 == "nodejs" { print $$2 }' .tool-versions)
WEB_PORT ?= 8080
COMPOSE := GO_VERSION=$(GO_VERSION) NODE_VERSION=$(NODE_VERSION) VERSION=$(VERSION) WEB_PORT=$(WEB_PORT) docker compose

.PHONY: help setup check doctor fmt fmt-check lint test build dev-backend dev-frontend \
        image up down logs smoke dockerfile-lint pr-size \
        deploy deploy-plan deploy-bootstrap deploy-bootstrap-plan deploy-destroy terraform-fmt terraform-fmt-check terraform-validate \
        docs-check practices-check standards-check hci-check bundle-budget shell-lint actions-lint \
        backend-fmt backend-fmt-check backend-lint backend-test backend-build backend-deps-check \
        frontend-fmt frontend-fmt-check frontend-typecheck frontend-lint frontend-test frontend-build frontend-deps-check e2e chromium-check

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-20s\033[0m %s\n", $$1, $$2}'

# Every gate. CI calls this same target.
check: fmt-check lint test build bundle-budget e2e docs-check practices-check standards-check hci-check terraform-validate ## Run every gate

setup: ## Install the dependencies (Go modules, npm packages)
	cd $(BACKEND) && go mod download
	cd $(FRONTEND) && npm ci

doctor: ## Compare local Go / Node / golangci-lint / actionlint / Terraform with .tool-versions
	bash scripts/doctor.sh

fmt: backend-fmt frontend-fmt terraform-fmt ## Format all code in place
fmt-check: backend-fmt-check frontend-fmt-check terraform-fmt-check ## Verify formatting without changing files
lint: backend-lint frontend-lint shell-lint actions-lint ## Run every linter
test: backend-test frontend-test ## Run every test
build: backend-build frontend-build ## Build the API server (backend/bin/server) and the screen (frontend/dist)

dev-backend: ## Run the API server on PORT (default 8080); settings come only from the environment
	cd $(BACKEND) && go run ./cmd/server

# --- backend -----------------------------------------------------------------

backend-fmt: ## gofmt in place
	cd $(BACKEND) && gofmt -w .

backend-fmt-check: ## Fail if any Go file is not gofmt-ed
	@cd $(BACKEND) && out=$$(gofmt -l .); if [ -n "$$out" ]; then echo "gofmt needed:"; echo "$$out"; exit 1; fi

backend-lint: ## go vet + golangci-lint (the config is verified first)
	cd $(BACKEND) && go vet ./... && golangci-lint config verify && golangci-lint run ./...

backend-test: ## Go tests with the race detector and coverage (GOTEST_FLAGS)
	cd $(BACKEND) && go test $(GOTEST_FLAGS) ./...

backend-build: ## Compile the API server to backend/bin/server
	cd $(BACKEND) && go build -ldflags "-X github.com/hassaku63/chord-rambler/backend/internal/httpapi.Version=$(VERSION)" -o bin/server ./cmd/server

backend-deps-check: ## go.mod / go.sum are tidy (needs the network; CI runs it)
	cd $(BACKEND) && go mod tidy -diff

# --- frontend ----------------------------------------------------------------

dev-frontend: ## Run the Vite dev server on :5173; /api goes to API_UPSTREAM (default http://localhost:8080)
	cd $(FRONTEND) && npm run dev

frontend-fmt: ## prettier --write
	cd $(FRONTEND) && npm run format

frontend-fmt-check: ## prettier --check
	cd $(FRONTEND) && npm run format:check

frontend-typecheck: ## tsc -b, after checking that the generated API types match the contract
	bash scripts/check-api-types.sh
	cd $(FRONTEND) && npm run typecheck

frontend-lint: frontend-typecheck ## eslint, after the type check
	cd $(FRONTEND) && npm run lint

frontend-test: ## vitest
	cd $(FRONTEND) && npm test

frontend-build: ## Type check and build the screen to frontend/dist
	cd $(FRONTEND) && npm run build

frontend-deps-check: ## Production npm dependencies have no high vulnerabilities (needs the network; CI runs it)
	cd $(FRONTEND) && npm audit --omit=dev --audit-level=high

# Needs Chromium: `cd frontend && npx playwright install chromium`, or PW_CHROMIUM_PATH.
e2e: chromium-check backend-build ## The screen end to end in Chromium: the scenario, axe-core and the layout
	cd $(FRONTEND) && npx playwright test

# Stops with the way to get Chromium when there is none. With PW_CHROMIUM_PATH set, Playwright uses that path as it is.
chromium-check:
	@cd $(FRONTEND) && if [ -z "$$PW_CHROMIUM_PATH" ] && ! [ -x "$$(node -p "require('@playwright/test').chromium.executablePath()")" ]; then \
		echo "e2e: no Chromium for Playwright. Get one with 'cd frontend && npx playwright install chromium'" >&2; \
		echo "     (on Linux without the OS libraries: 'npx playwright install --with-deps chromium')," >&2; \
		echo "     or point PW_CHROMIUM_PATH at a Chromium on this machine." >&2; \
		exit 1; \
	fi

# --- containers (need Docker; CI runs them) ------------------------------------

image: ## Build the api and web images (Docker)
	$(COMPOSE) build

up: ## Build and start the stack on http://localhost:$(WEB_PORT) (Docker)
	$(COMPOSE) up -d --build --wait

down: ## Stop the stack
	$(COMPOSE) down

logs: ## Print the stack's logs
	$(COMPOSE) logs

smoke: ## Smoke test the running stack (scripts/smoke.sh)
	bash scripts/smoke.sh http://localhost:$(WEB_PORT) "$(VERSION)"

dockerfile-lint: ## hadolint the Dockerfile, with a local hadolint or the pinned image (needs one of them; CI runs it)
	@v=$$(awk '$$1 == "hadolint" { print $$2 }' .tool-versions); \
	if command -v hadolint >/dev/null; then hadolint Dockerfile; \
	elif docker info >/dev/null 2>&1; then docker run --rm -i "hadolint/hadolint:v$$v" < Dockerfile; \
	else echo "dockerfile-lint: needs hadolint $$v or a running Docker"; exit 1; fi

# --- deployment to ECS (docs/dev/deploy.md; the account is the one AWS_PROFILE or the environment signs in to) ---

deploy-bootstrap-plan: ## Show what make deploy-bootstrap would change
	bash scripts/bootstrap.sh plan

deploy-bootstrap: ## Create the state bucket with Terraform (asks first)
	bash scripts/bootstrap.sh apply

deploy: ## Build and push the images of HEAD to ECR, then terraform apply
	bash scripts/deploy.sh apply

deploy-plan: ## Show what make deploy would change
	bash scripts/deploy.sh plan

deploy-destroy: ## Remove everything Terraform made (the state bucket stays)
	bash scripts/deploy.sh destroy

terraform-fmt: ## terraform fmt in place
	terraform fmt -recursive deploy

terraform-fmt-check: ## Fail if any Terraform file is not terraform fmt-ed
	terraform fmt -check -recursive deploy

# Its own data directory, so the S3 backend that make deploy sets up (and its
# AWS session) is not needed here. -lockfile=readonly: the hashes in
# .terraform.lock.hcl are what is checked, as in CI and in a deployment.
terraform-validate: ## terraform validate of deploy/terraform and deploy/bootstrap without a backend (fetches the provider the first time)
	@for dir in deploy/terraform deploy/bootstrap; do \
	  TF_DATA_DIR=.terraform/validate terraform -chdir="$$dir" init -backend=false -input=false -lockfile=readonly >/dev/null && \
	  TF_DATA_DIR=.terraform/validate terraform -chdir="$$dir" validate || exit 1; \
	done

# --- size of the change ------------------------------------------------------

PR_BASE ?= origin/main
pr-size: ## Count the lines this branch changes against PR_BASE (default origin/main); warn over 600, fail over 1000
	bash scripts/check-pr-size.sh $(PR_BASE)

# --- size of what loads first ------------------------------------------------

bundle-budget: ## gzip size of what index.html loads up front is within the budget (needs frontend/dist; scripts/check-bundle-size.sh)
	bash scripts/check-bundle-size.sh

# --- documents and scripts ---------------------------------------------------

docs-check: ## Verify links and paths in Markdown, and the length of AGENTS.md and CLAUDE.md (scripts/check-docs.sh)
	bash scripts/check-docs.sh

practices-check: ## Verify the shape of the practice index (scripts/check-practices.sh)
	bash scripts/check-practices.sh

standards-check: ## Verify the shape of the standards index (scripts/check-standards.sh)
	bash scripts/check-standards.sh

hci-check: ## Verify the shape of the HCI index (scripts/check-hci.sh)
	bash scripts/check-hci.sh

shell-lint: ## shellcheck the scripts (install: apt install shellcheck, or brew install shellcheck)
	@command -v shellcheck >/dev/null || { echo "shellcheck not found: apt install shellcheck, or brew install shellcheck"; exit 1; }
	shellcheck scripts/*.sh

actions-lint: ## actionlint the GitHub workflows, with a local actionlint or the pinned image
	@v=$$(awk '$$1 == "actionlint" { print $$2 }' .tool-versions); \
	if command -v actionlint >/dev/null; then actionlint; \
	elif docker info >/dev/null 2>&1; then docker run --rm -v "$$PWD:/repo" -w /repo "rhysd/actionlint:$$v"; \
	else echo "actions-lint: needs actionlint $$v or a running Docker"; exit 1; fi
