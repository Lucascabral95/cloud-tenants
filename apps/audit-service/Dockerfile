FROM golang:1.25-alpine AS build

WORKDIR /src
COPY go.mod ./
RUN go mod download
COPY . .
RUN go build -o /out/audit-service ./cmd/server

FROM alpine:3.21

RUN adduser -D -g "" cloudtenants
USER cloudtenants
COPY --from=build /out/audit-service /usr/local/bin/audit-service
EXPOSE 8085
ENTRYPOINT ["audit-service"]
