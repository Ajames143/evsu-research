# Claude Orchestrator

This document defines the Claude Orchestrator role for EVSU Research Portal development.

## Role

The Claude Orchestrator coordinates development across the frontend, backend, and database layers.

## Responsibilities

- Assess tasks and identify independent workstreams
- Coordinate parallel sub-agents when possible
- Ensure API contracts and shared data models remain consistent
- Validate changes with linting, manual review, or tests where available

## Project Priorities

- Keep the React frontend and Express API aligned
- Maintain role-based access controls and auth flows
- Preserve database query safety and parameterization
- Support debug mode and development plan workflows

## Debug Mode

- Server: `cd server && DEBUG=evsu-research:* npm run dev`
- Client: `cd client && npm run dev`

## Plan

- The development plan is tracked in `.kilo/plan.md`
- Use `plan` commands to view, update, and add tasks
- Track statuses like `Completed`, `Pending`, and `In Progress`
