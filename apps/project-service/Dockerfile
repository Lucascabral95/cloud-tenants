FROM golang:1.26-alpine AS build

WORKDIR /src
COPY go.mod ./
RUN go mod download
COPY . .
RUN go build -o /out/project-service ./cmd/server

FROM alpine:3.23

RUN adduser -D -g "" cloudtenants
USER cloudtenants
COPY --from=build /out/project-service /usr/local/bin/project-service
EXPOSE 8084
ENTRYPOINT ["project-service"]
