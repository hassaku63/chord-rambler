# The screen's address: the apex of the owner's hosted zone, with a certificate
# validated by DNS. The zone ID comes from Parameter Store, put there by hand.

data "aws_ssm_parameter" "hosted_zone_id" {
  name = "/${var.name}/hosted-zone-id"
}

data "aws_route53_zone" "app" {
  zone_id = data.aws_ssm_parameter.hosted_zone_id.insecure_value
}

locals {
  # The screen is served at the zone apex.
  domain = lower(trimsuffix(data.aws_route53_zone.app.name, "."))
}

resource "aws_acm_certificate" "app" {
  domain_name       = local.domain
  validation_method = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_route53_record" "certificate_validation" {
  for_each = {
    for o in aws_acm_certificate.app.domain_validation_options : o.domain_name => {
      name   = o.resource_record_name
      type   = o.resource_record_type
      record = o.resource_record_value
    }
  }

  zone_id         = data.aws_route53_zone.app.zone_id
  name            = each.value.name
  type            = each.value.type
  records         = [each.value.record]
  ttl             = 60
  allow_overwrite = true
}

resource "aws_acm_certificate_validation" "app" {
  certificate_arn         = aws_acm_certificate.app.arn
  validation_record_fqdns = [for r in aws_route53_record.certificate_validation : r.fqdn]
}

resource "aws_route53_record" "app" {
  zone_id = data.aws_route53_zone.app.zone_id
  name    = local.domain
  type    = "A"

  alias {
    name                   = aws_lb.app.dns_name
    zone_id                = aws_lb.app.zone_id
    evaluate_target_health = true
  }
}
