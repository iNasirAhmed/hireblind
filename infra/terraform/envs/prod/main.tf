# Production. This file says which pieces production is made of and with what values;
# how each piece is built is in ../../modules.

# Google Cloud services are switched off in a new project. Compute Engine (networks, VMs)
# has to be switched on before anything in it can be created.
resource "google_project_service" "compute" {
  service = "compute.googleapis.com"
  # Removing this line from the code later must not switch the service off under running VMs.
  disable_on_destroy = false
}

# A module call: "build the network piece, with these inputs". `source` is the folder to use.
module "network" {
  source = "../../modules/network"

  name   = "hireblind"
  region = var.region

  # Terraform works out most ordering by itself, from which values refer to which. Nothing in
  # the network refers to the service above, so the order is stated: service first.
  depends_on = [google_project_service.compute]
}
