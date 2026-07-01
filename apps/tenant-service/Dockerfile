FROM golang:1.26-alpine AS build

WORKDIR /src
COPY go.mod ./
RUN go mod download
COPY . .
RUN go build -o /out/tenant-service ./cmd/server

FROM alpine:3.24

RUN adduser -D -g "" cloudtenants
USER cloudtenants
COPY --from=build /out/tenant-service /usr/local/bin/tenant-service
EXPOSE 8082
ENTRYPOINT ["tenant-service"]
