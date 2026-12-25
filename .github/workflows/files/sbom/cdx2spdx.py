#!/usr/bin/env python3
"""Convert the CycloneDX JSON SBOM of cyclonedx-npm to an SPDX 2.3 JSON document.

Usage: cdx2spdx.py INPUT OUTPUT --name NAME --version VERSION --created TIME

TIME is an RFC 3339 UTC time such as 2026-12-25T10:00:00Z (the release commit time, so that the
same input gives the same output).

Generic converters drop npm package data. This one keeps the package name with its scope, the
download location and checksum (npm `resolved` and `integrity`), the homepage, the originator, the
description, the declared license, the package URL and the dependency graph.
"""
import argparse
import hashlib
import json
import re

# CycloneDX hash algorithms and their SPDX names.
CHECKSUM_ALGS = {"SHA-1": "SHA1", "SHA-256": "SHA256", "SHA-384": "SHA384", "SHA-512": "SHA512"}


def spdx_id(bom_ref):
    """An SPDX ID may only contain letters, digits, `.` and `-`."""
    return "SPDXRef-" + re.sub(r"[^A-Za-z0-9.-]", "-", bom_ref)


def package_name(component):
    if component.get("group"):
        return f"{component['group']}/{component['name']}"
    return component["name"]


def declared_license(component):
    exprs = []
    for item in component.get("licenses", []):
        if "expression" in item:
            exprs.append(item["expression"])
        elif "id" in item.get("license", {}):
            exprs.append(item["license"]["id"])
    # A license given only by name is not an SPDX expression.
    if not exprs:
        return "NOASSERTION"
    if len(exprs) == 1:
        return exprs[0]
    return " AND ".join(f"({e})" for e in exprs)


def to_package(component, purpose):
    refs = {ref["type"]: ref for ref in component.get("externalReferences", [])}
    dist = refs.get("distribution", {})
    pkg = {
        "SPDXID": spdx_id(component["bom-ref"]),
        "name": package_name(component),
        "versionInfo": component.get("version", ""),
        "downloadLocation": dist.get("url", "NOASSERTION"),
        "filesAnalyzed": False,
        "licenseConcluded": "NOASSERTION",
        "licenseDeclared": declared_license(component),
        "copyrightText": "NOASSERTION",
        "primaryPackagePurpose": purpose,
    }
    checksums = [
        {"algorithm": CHECKSUM_ALGS[h["alg"]], "checksumValue": h["content"]}
        for h in dist.get("hashes", [])
        if h["alg"] in CHECKSUM_ALGS
    ]
    if checksums:
        pkg["checksums"] = checksums
    if "website" in refs:
        pkg["homepage"] = refs["website"]["url"]
    if component.get("author"):
        pkg["originator"] = f"Person: {component['author']}"
    if component.get("description"):
        pkg["description"] = component["description"]
    if component.get("purl"):
        pkg["externalRefs"] = [{
            "referenceCategory": "PACKAGE-MANAGER",
            "referenceType": "purl",
            "referenceLocator": component["purl"],
        }]
    return pkg


def walk(components):
    for component in components:
        yield component
        yield from walk(component.get("components", []))


def convert(bom, name, version, created):
    root = bom["metadata"]["component"]
    packages = [to_package(root, "APPLICATION")]
    refs = {root["bom-ref"]}
    for component in walk(bom.get("components", [])):
        if component["bom-ref"] not in refs:
            refs.add(component["bom-ref"])
            packages.append(to_package(component, "LIBRARY"))

    relationships = [{
        "spdxElementId": "SPDXRef-DOCUMENT",
        "relationshipType": "DESCRIBES",
        "relatedSpdxElement": spdx_id(root["bom-ref"]),
    }]
    for dep in bom.get("dependencies", []):
        for target in dep.get("dependsOn", []):
            if dep["ref"] in refs and target in refs:
                relationships.append({
                    "spdxElementId": spdx_id(dep["ref"]),
                    "relationshipType": "DEPENDS_ON",
                    "relatedSpdxElement": spdx_id(target),
                })

    tools = [
        f"Tool: {tool['name']}-{tool.get('version', '')}"
        for tool in bom["metadata"].get("tools", {}).get("components", [])
    ]
    # A unique namespace that does not change for the same input.
    digest = hashlib.sha256(json.dumps(bom, sort_keys=True).encode()).hexdigest()[:16]
    return {
        "spdxVersion": "SPDX-2.3",
        "dataLicense": "CC0-1.0",
        "SPDXID": "SPDXRef-DOCUMENT",
        "name": f"{name}-{version}",
        "documentNamespace": f"https://spdx.org/spdxdocs/{name}-{version}-{digest}",
        "creationInfo": {
            "created": created,
            "creators": tools + ["Tool: cdx2spdx"],
            "comment": "Converted from the CycloneDX SBOM of the same release.",
        },
        "packages": packages,
        "relationships": relationships,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("input", help="CycloneDX JSON file")
    parser.add_argument("output", help="SPDX JSON file to write")
    parser.add_argument("--name", required=True, help="document name, such as sylvia-iot-gui")
    parser.add_argument("--version", required=True, help="release version, such as 0.1.6")
    parser.add_argument("--created", required=True, help="RFC 3339 UTC time")
    args = parser.parse_args()
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z", args.created):
        parser.error("--created must look like 2026-12-25T10:00:00Z")

    with open(args.input, encoding="utf-8") as f:
        bom = json.load(f)
    doc = convert(bom, args.name, args.version, args.created)
    with open(args.output, "w", encoding="utf-8") as f:
        json.dump(doc, f, indent=2, ensure_ascii=False)
        f.write("\n")


if __name__ == "__main__":
    main()
