FROM golang:1.25-alpine AS build

WORKDIR /src
COPY go.mod ./
RUN go mod download
COPY . .
RUN go build -o /out/usage-service ./cmd/server

FROM alpine:3.21

RUN adduser -D -g "" cloudtenants
USER cloudtenants
COPY --from=build /out/usage-service /usr/local/bin/usage-service
EXPOSE 8083
ENTRYPOINT ["usage-service"]
