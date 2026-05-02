Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

buf generate proto --template proto/buf.gen.yaml
