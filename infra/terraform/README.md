# Infrastructure

Everything HireBlind runs on in Google Cloud is described here as Terraform code, so it can be
reviewed in a pull request and rebuilt from nothing.

## Layout

```
infra/terraform/
  bootstrap/     run once, by hand: the bucket that holds Terraform's state
  modules/       reusable pieces (network, app VM, storage), each a folder with inputs and outputs
  envs/prod/     the production environment: calls the modules with production's values
```

So far there is one module, `network`. The storage buckets and the VM follow.

## What is and is not in git

* Committed: the `.tf` files and `.terraform.lock.hcl` (the exact plugin versions).
* Never committed: state (`*.tfstate`, it can contain secrets), real settings (`*.tfvars`) and
  downloaded plugins (`.terraform/`). State lives in the bucket that `bootstrap/` creates.

## First run: bootstrap

Needs the [gcloud CLI](https://cloud.google.com/sdk/docs/install) and
[Terraform](https://developer.hashicorp.com/terraform/install) 1.9 or newer.

```bash
gcloud auth application-default login          # lets Terraform act as you
cd infra/terraform/bootstrap
cp terraform.tfvars.example terraform.tfvars   # then set project_id and region
terraform init                                 # downloads the Google plugin
terraform plan                                 # shows what would be created; changes nothing
terraform apply                                # creates the state bucket, after you type "yes"
```

## Every run after that: an environment

```bash
cd infra/terraform/envs/prod
cp terraform.tfvars.example terraform.tfvars                   # project_id and region
cp backend.gcs.tfbackend.example backend.gcs.tfbackend         # the state bucket's name
terraform init -backend-config=backend.gcs.tfbackend           # once: connects to the state bucket
terraform plan -out=tfplan                                     # what would change
terraform apply tfplan                                         # make exactly those changes
```
