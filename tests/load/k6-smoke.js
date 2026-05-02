import http from "k6/http";
import { check } from "k6";

export const options = {
  vus: 5,
  duration: "30s"
};

export default function () {
  const response = http.get("http://localhost:8080/health");
  check(response, {
    "gateway is healthy": (item) => item.status === 200
  });
}
