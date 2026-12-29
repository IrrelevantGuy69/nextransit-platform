FROM golang:alpine AS builder

WORKDIR /app
ENV GOTOOLCHAIN=auto

RUN apk add --no-cache git ca-certificates

COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /app/nextransit-api ./cmd/api

FROM alpine:3.21

WORKDIR /app
RUN apk add --no-cache ca-certificates tzdata

COPY --from=builder /app/nextransit-api /app/nextransit-api
COPY --from=builder /app/migrations /app/migrations

EXPOSE 8081

CMD ["/app/nextransit-api"]
