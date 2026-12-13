# Distributed Image Processing System

A distributed image-processing platform built using Node.js, TypeScript,
RabbitMQ, PostgreSQL, RustFS, and Kubernetes.

## Microservices

- Image API
- Image Processing Worker
- Stats API

## Architecture

The Image API accepts image-processing requests and publishes jobs to
RabbitMQ. Independent worker services consume jobs, process images,
and store results. The Stats API exposes system statistics and metrics.

## Project Structure

- image-api/
- image-worker/
- stats-api/
- infrastructure/
- docs/
