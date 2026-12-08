using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using System.Text.RegularExpressions;

public class GeometryManager : MonoBehaviour {

	public GameObject player;
	private Renderer[] teleport;

	private Renderer oldRenderer;

	string pattern = @"(?<=\[)(.*?)(?=\])";

	// Use this for initialization
	void Start () {
		teleport = this.GetComponentsInChildren<Renderer>();
	}
	
	// Update is called once per frame
	void Update () {
		
	}

	public void Search(string ID){
		foreach (Renderer meshElement in teleport) {
			string elementName = meshElement.transform.name;

			/* for FBX */
			Match match = 	Regex.Match(elementName, pattern);
			string elementID = match.Value;

			/* for IFC > OBJ
			string[] arrName = elementName.Split (':');
			string[] arrID = arrName [2].Split ('_');
			string elementID = arrID [0];
			*/

			if (ID == elementID) {
				Debug.Log (ID + " == " + elementID);
				Teleport (meshElement);
				//highlight selected object
				meshElement.material.shader = Shader.Find("Self-Illumin/Outlined Diffuse");
				//meshElement.enabled = true;
			} else {
				meshElement.material.shader = Shader.Find("Diffuse");
				//meshElement.enabled = false;
			}
		}
	}

	void Teleport(Renderer meshElement){
		player.transform.position = meshElement.bounds.max;
	}

}
