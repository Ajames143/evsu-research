# Claude for EVSU Research Portal

This document describes the Claude assistant configuration and the key helper files for the EVSU Research Portal project.

## Purpose

Claude helps coordinate development tasks across the full-stack repository:
- `client/`: React + Vite frontend
- `server/`: Express + MySQL backend
- `.kilo/`: project automation and orchestration metadata

## Main Capabilities

- Understand repository structure and conventions
- Help with frontend, backend, database, auth, and deployment work
- Run debug mode and plan commands through `.kilo` tooling
- Coordinate tasks using the Claude Orchestrator pattern

## Relevant project files

- `.kilo/agent/claude-orchestrator.md`
- `.kilo/skills/evsu-research/SKILL.md`
- `.kilo/command/debug.md`
- `.kilo/command/plan.md`
- `.kilo/plan.md`

## How to use

- Use the Claude orchestrator to break large tasks into parallel workstreams
- Use `debug` to start server/client in verbose/dev mode
- Use `plan` to inspect and update the development roadmap

## Notes

- The repository is organized around a React frontend and Express backend with MySQL
- Debug mode is supported for both the server and client
- The development plan is stored in `.kilo/plan.md`
